import { Router, type Request, type Response } from 'express';
import {
  getSupabaseAdmin,
  getSupabaseAuthClient,
  isSupabaseConfigured,
  requireSupabaseUser,
  type AuthenticatedRequest,
} from './supabase.ts';

export const dbRouter = Router();

const ALLOWED_SEASONS = new Set(['spring', 'summer', 'autumn', 'winter']);
const ALLOWED_ANIME = new Set(['off', 'shojo', 'shonen', 'neon']);
const ALLOWED_STRENGTH = new Set(['strong', 'partial', 'thin']);

function sendDbError(res: Response, error: unknown, fallback = 'Database request failed.'): void {
  const errObj = error as { status?: number; message?: string };
  if (typeof errObj?.status === 'number' && errObj.status >= 400 && errObj.status < 600) {
    res.status(errObj.status).json({ error: fallback });
    return;
  }
  console.error('[db] Operation failed:', errObj?.message || 'unknown error');
  res.status(500).json({ error: fallback });
}

function ensureConfigured(res: Response): boolean {
  if (!isSupabaseConfigured()) {
    res.status(503).json({ error: 'Database is not configured on the server yet.' });
    return false;
  }
  return true;
}

function normalizeEntry(raw: unknown): {
  entry_code: string;
  entry_date: string;
  source: string;
  content: string;
  is_private: boolean;
} | null {
  if (!raw || typeof raw !== 'object') return null;
  const item = raw as Record<string, unknown>;
  const code = typeof item.id === 'string' ? item.id.trim().slice(0, 32) : '';
  const content = typeof item.text === 'string' ? item.text.trim().slice(0, 8000) : '';
  if (!code || !content) return null;

  return {
    entry_code: code,
    entry_date: typeof item.date === 'string' ? item.date.trim().slice(0, 32) : '',
    source: typeof item.src === 'string' ? item.src.trim().slice(0, 120) : 'pasted.txt',
    content,
    is_private: Boolean(item.priv),
  };
}

/* ==================== Auth Routes ==================== */

dbRouter.post('/auth/signup', async (req: Request, res: Response) => {
  if (!ensureConfigured(res)) return;
  try {
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const name = typeof req.body?.name === 'string' ? req.body.name.trim().slice(0, 120) : '';

    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
      res.status(400).json({ error: 'Enter a valid email address.' });
      return;
    }
    if (password.length < 8) {
      res.status(400).json({ error: 'Password must be at least 8 characters.' });
      return;
    }
    if (!name) {
      res.status(400).json({ error: 'Enter your name.' });
      return;
    }

    const authClient = getSupabaseAuthClient();
    const { data, error } = await authClient.auth.signUp({
      email,
      password,
      options: {
        data: { full_name: name },
      },
    });

    if (error || !data.user) {
      res.status(400).json({ error: 'Could not create account with those details.' });
      return;
    }

    res.status(201).json({
      user: {
        id: data.user.id,
        email: data.user.email || email,
        name,
      },
      accessToken: data.session?.access_token || null,
      refreshToken: data.session?.refresh_token || null,
    });
  } catch (error) {
    sendDbError(res, error, 'Could not create account right now.');
  }
});

dbRouter.post('/auth/login', async (req: Request, res: Response) => {
  if (!ensureConfigured(res)) return;
  try {
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || !password) {
      res.status(400).json({ error: 'Email and password are required.' });
      return;
    }

    const authClient = getSupabaseAuthClient();
    const { data, error } = await authClient.auth.signInWithPassword({ email, password });

    if (error || !data.user || !data.session) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }

    const metaName =
      typeof data.user.user_metadata?.full_name === 'string'
        ? data.user.user_metadata.full_name
        : email.split('@')[0];

    res.json({
      user: {
        id: data.user.id,
        email: data.user.email || email,
        name: metaName,
      },
      accessToken: data.session.access_token,
      refreshToken: data.session.refresh_token,
    });
  } catch (error) {
    sendDbError(res, error, 'Could not sign in right now.');
  }
});

dbRouter.get('/auth/me', requireSupabaseUser, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from('profiles')
      .select('id, email, full_name, created_at')
      .eq('id', req.userId!)
      .maybeSingle();

    if (error) {
      sendDbError(res, error, 'Could not load profile.');
      return;
    }

    res.json({
      user: {
        id: req.userId,
        email: data?.email || req.userEmail || '',
        name: data?.full_name || '',
      },
    });
  } catch (error) {
    sendDbError(res, error, 'Could not load profile.');
  }
});

/* ==================== Workspace Snapshot ==================== */

dbRouter.get('/workspace', requireSupabaseUser, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const supabase = getSupabaseAdmin();
    const userId = req.userId!;

    const [entriesRes, analysisRes, chatRes, planRes, storyRes, prefsRes] = await Promise.all([
      supabase
        .from('entries')
        .select('entry_code, entry_date, source, content, is_private')
        .eq('user_id', userId)
        .order('created_at', { ascending: true }),
      supabase
        .from('analyses')
        .select('summary, limits, items, months, updated_at')
        .eq('user_id', userId)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle(),
      supabase
        .from('chat_messages')
        .select('id, role, content, evidence, evidence_strength')
        .eq('user_id', userId)
        .order('created_at', { ascending: true })
        .limit(200),
      supabase
        .from('plans')
        .select('goals, start_items, stop_items, keep_items, risks, updated_at')
        .eq('user_id', userId)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle(),
      supabase
        .from('stories')
        .select('markdown, used_entry_count, updated_at')
        .eq('user_id', userId)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle(),
      supabase
        .from('user_preferences')
        .select('season_theme, anime_style, dark_mode')
        .eq('user_id', userId)
        .maybeSingle(),
    ]);

    if (entriesRes.error) throw entriesRes.error;
    if (analysisRes.error) throw analysisRes.error;
    if (chatRes.error) throw chatRes.error;
    if (planRes.error) throw planRes.error;
    if (storyRes.error) throw storyRes.error;
    if (prefsRes.error) throw prefsRes.error;

    res.json({
      entries: (entriesRes.data || []).map((row) => ({
        id: row.entry_code,
        date: row.entry_date,
        src: row.source,
        text: row.content,
        priv: row.is_private,
      })),
      insights: analysisRes.data
        ? {
            summary: analysisRes.data.summary,
            limits: analysisRes.data.limits,
            items: analysisRes.data.items,
            months: analysisRes.data.months,
          }
        : null,
      chat: (chatRes.data || []).map((row) => ({
        id: row.id,
        role: row.role,
        text: row.content,
        evidence: row.evidence || [],
        evidenceStrength: row.evidence_strength || undefined,
      })),
      plan: planRes.data
        ? {
            goals: planRes.data.goals,
            start: planRes.data.start_items,
            stop: planRes.data.stop_items,
            keep: planRes.data.keep_items,
            risks: planRes.data.risks,
          }
        : null,
      story: storyRes.data?.markdown || '',
      storyUsedCount: storyRes.data?.used_entry_count ?? null,
      preferences: prefsRes.data || null,
    });
  } catch (error) {
    sendDbError(res, error, 'Could not load workspace data.');
  }
});

/* ==================== Entries Routes ==================== */

dbRouter.get('/entries', requireSupabaseUser, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from('entries')
      .select('entry_code, entry_date, source, content, is_private')
      .eq('user_id', req.userId!)
      .order('created_at', { ascending: true });

    if (error) {
      sendDbError(res, error, 'Could not load entries.');
      return;
    }

    res.json({
      entries: (data || []).map((row) => ({
        id: row.entry_code,
        date: row.entry_date,
        src: row.source,
        text: row.content,
        priv: row.is_private,
      })),
    });
  } catch (error) {
    sendDbError(res, error, 'Could not load entries.');
  }
});

dbRouter.post('/entries', requireSupabaseUser, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const rawList: unknown[] = Array.isArray(req.body?.entries)
      ? req.body.entries
      : [req.body?.entry];
    const normalized = rawList
      .slice(0, 400)
      .map((item: unknown) => normalizeEntry(item))
      .filter((item): item is NonNullable<ReturnType<typeof normalizeEntry>> => item !== null)
      .map((item) => ({ ...item, user_id: req.userId! }));

    if (!normalized.length) {
      res.status(400).json({ error: 'Provide at least one valid entry.' });
      return;
    }

    const supabase = getSupabaseAdmin();
    const { error } = await supabase
      .from('entries')
      .upsert(normalized, { onConflict: 'user_id,entry_code' });

    if (error) {
      sendDbError(res, error, 'Could not save entries.');
      return;
    }

    res.status(201).json({ saved: normalized.length });
  } catch (error) {
    sendDbError(res, error, 'Could not save entries.');
  }
});

dbRouter.patch(
  '/entries/:entryCode',
  requireSupabaseUser,
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const entryCode = String(req.params.entryCode || '').trim().slice(0, 32);
      if (!entryCode) {
        res.status(400).json({ error: 'Invalid entry ID.' });
        return;
      }

      const patch: Record<string, unknown> = {};
      if (typeof req.body?.priv === 'boolean') {
        patch.is_private = req.body.priv;
      }
      if (typeof req.body?.text === 'string' && req.body.text.trim()) {
        patch.content = req.body.text.trim().slice(0, 8000);
      }
      if (typeof req.body?.date === 'string') {
        patch.entry_date = req.body.date.trim().slice(0, 32);
      }

      if (!Object.keys(patch).length) {
        res.status(400).json({ error: 'No valid update fields supplied.' });
        return;
      }

      const supabase = getSupabaseAdmin();
      const { error } = await supabase
        .from('entries')
        .update(patch)
        .eq('user_id', req.userId!)
        .eq('entry_code', entryCode);

      if (error) {
        sendDbError(res, error, 'Could not update entry.');
        return;
      }

      res.json({ updated: true });
    } catch (error) {
      sendDbError(res, error, 'Could not update entry.');
    }
  },
);

dbRouter.post(
  '/entries/mark-private',
  requireSupabaseUser,
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const keyword = typeof req.body?.keyword === 'string' ? req.body.keyword.trim() : '';
      if (!keyword || keyword.length > 120) {
        res.status(400).json({ error: 'Provide a valid keyword.' });
        return;
      }

      const escaped = keyword.replace(/[%_\\]/g, '\\$&');
      const supabase = getSupabaseAdmin();
      const { data, error } = await supabase
        .from('entries')
        .update({ is_private: true })
        .eq('user_id', req.userId!)
        .ilike('content', `%${escaped}%`)
        .select('entry_code');

      if (error) {
        sendDbError(res, error, 'Could not update privacy flags.');
        return;
      }

      res.json({ updatedCount: data?.length || 0 });
    } catch (error) {
      sendDbError(res, error, 'Could not update privacy flags.');
    }
  },
);

dbRouter.delete(
  '/entries/:entryCode',
  requireSupabaseUser,
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const entryCode = String(req.params.entryCode || '').trim().slice(0, 32);
      if (!entryCode) {
        res.status(400).json({ error: 'Invalid entry ID.' });
        return;
      }

      const supabase = getSupabaseAdmin();
      const { error } = await supabase
        .from('entries')
        .delete()
        .eq('user_id', req.userId!)
        .eq('entry_code', entryCode);

      if (error) {
        sendDbError(res, error, 'Could not delete entry.');
        return;
      }

      res.json({ deleted: true });
    } catch (error) {
      sendDbError(res, error, 'Could not delete entry.');
    }
  },
);

dbRouter.delete('/entries', requireSupabaseUser, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const supabase = getSupabaseAdmin();
    const userId = req.userId!;

    const results = await Promise.all([
      supabase.from('entries').delete().eq('user_id', userId),
      supabase.from('analyses').delete().eq('user_id', userId),
      supabase.from('chat_messages').delete().eq('user_id', userId),
      supabase.from('plans').delete().eq('user_id', userId),
      supabase.from('stories').delete().eq('user_id', userId),
    ]);

    const firstError = results.find((r) => r.error)?.error;
    if (firstError) {
      sendDbError(res, firstError, 'Could not clear workspace data.');
      return;
    }

    res.json({ cleared: true });
  } catch (error) {
    sendDbError(res, error, 'Could not clear workspace data.');
  }
});

/* ==================== Analysis, Chat, Plan, Story, Preferences ==================== */

dbRouter.put('/analysis', requireSupabaseUser, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const summary = typeof req.body?.summary === 'string' ? req.body.summary.slice(0, 4000) : '';
    const limits = typeof req.body?.limits === 'string' ? req.body.limits.slice(0, 2000) : '';
    const items = Array.isArray(req.body?.items) ? req.body.items.slice(0, 30) : [];
    const months = Array.isArray(req.body?.months) ? req.body.months.slice(0, 24) : [];

    const supabase = getSupabaseAdmin();
    await supabase.from('analyses').delete().eq('user_id', req.userId!);
    const { error } = await supabase.from('analyses').insert({
      user_id: req.userId!,
      summary,
      limits,
      items,
      months,
    });

    if (error) {
      sendDbError(res, error, 'Could not save analysis.');
      return;
    }

    res.json({ saved: true });
  } catch (error) {
    sendDbError(res, error, 'Could not save analysis.');
  }
});

dbRouter.post('/chat', requireSupabaseUser, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const role = req.body?.role === 'assistant' ? 'assistant' : req.body?.role === 'user' ? 'user' : null;
    const content = typeof req.body?.text === 'string' ? req.body.text.trim().slice(0, 8000) : '';
    const evidence = Array.isArray(req.body?.evidence) ? req.body.evidence.slice(0, 50) : [];
    const strength =
      typeof req.body?.evidenceStrength === 'string' && ALLOWED_STRENGTH.has(req.body.evidenceStrength)
        ? req.body.evidenceStrength
        : null;

    if (!role || !content) {
      res.status(400).json({ error: 'Valid role and message text are required.' });
      return;
    }

    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from('chat_messages')
      .insert({
        user_id: req.userId!,
        role,
        content,
        evidence,
        evidence_strength: strength,
      })
      .select('id')
      .single();

    if (error) {
      sendDbError(res, error, 'Could not save chat message.');
      return;
    }

    res.status(201).json({ id: data.id });
  } catch (error) {
    sendDbError(res, error, 'Could not save chat message.');
  }
});

dbRouter.put('/plan', requireSupabaseUser, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const goals = Array.isArray(req.body?.goals) ? req.body.goals.slice(0, 10) : [];
    const startItems = Array.isArray(req.body?.start) ? req.body.start.slice(0, 20) : [];
    const stopItems = Array.isArray(req.body?.stop) ? req.body.stop.slice(0, 20) : [];
    const keepItems = Array.isArray(req.body?.keep) ? req.body.keep.slice(0, 20) : [];
    const risks = Array.isArray(req.body?.risks) ? req.body.risks.slice(0, 20) : [];

    const supabase = getSupabaseAdmin();
    await supabase.from('plans').delete().eq('user_id', req.userId!);
    const { error } = await supabase.from('plans').insert({
      user_id: req.userId!,
      goals,
      start_items: startItems,
      stop_items: stopItems,
      keep_items: keepItems,
      risks,
    });

    if (error) {
      sendDbError(res, error, 'Could not save plan.');
      return;
    }

    res.json({ saved: true });
  } catch (error) {
    sendDbError(res, error, 'Could not save plan.');
  }
});

dbRouter.put('/story', requireSupabaseUser, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const markdown = typeof req.body?.story === 'string' ? req.body.story.slice(0, 20000) : '';
    const usedCount =
      typeof req.body?.usedCount === 'number' && Number.isFinite(req.body.usedCount)
        ? Math.max(0, Math.floor(req.body.usedCount))
        : 0;

    const supabase = getSupabaseAdmin();
    await supabase.from('stories').delete().eq('user_id', req.userId!);
    const { error } = await supabase.from('stories').insert({
      user_id: req.userId!,
      markdown,
      used_entry_count: usedCount,
    });

    if (error) {
      sendDbError(res, error, 'Could not save story.');
      return;
    }

    res.json({ saved: true });
  } catch (error) {
    sendDbError(res, error, 'Could not save story.');
  }
});

dbRouter.put(
  '/preferences',
  requireSupabaseUser,
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const seasonTheme =
        typeof req.body?.season === 'string' && ALLOWED_SEASONS.has(req.body.season)
          ? req.body.season
          : 'spring';
      const animeStyle =
        typeof req.body?.animeStyle === 'string' && ALLOWED_ANIME.has(req.body.animeStyle)
          ? req.body.animeStyle
          : 'shojo';
      const darkMode = Boolean(req.body?.darkMode);

      const supabase = getSupabaseAdmin();
      const { error } = await supabase.from('user_preferences').upsert({
        user_id: req.userId!,
        season_theme: seasonTheme,
        anime_style: animeStyle,
        dark_mode: darkMode,
      });

      if (error) {
        sendDbError(res, error, 'Could not save preferences.');
        return;
      }

      res.json({ saved: true });
    } catch (error) {
      sendDbError(res, error, 'Could not save preferences.');
    }
  },
);
