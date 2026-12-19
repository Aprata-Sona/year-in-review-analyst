import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { NextFunction, Request, Response } from 'express';

export interface AuthenticatedRequest extends Request {
  userId?: string;
  userEmail?: string;
}

let cachedAdminClient: SupabaseClient | null = null;
let cachedAuthClient: SupabaseClient | null = null;

function readEnv(name: string): string {
  return (process.env[name] || '').trim();
}

export function isSupabaseConfigured(): boolean {
  const url = readEnv('SUPABASE_URL');
  const serviceKey = readEnv('SUPABASE_SERVICE_ROLE_KEY');
  return Boolean(url && serviceKey);
}

/**
 * Returns a lazy, server-only Supabase admin client using SUPABASE_SERVICE_ROLE_KEY.
 * Never expose this client or key to browser code.
 */
export function getSupabaseAdmin(): SupabaseClient {
  if (cachedAdminClient) return cachedAdminClient;

  const url = readEnv('SUPABASE_URL');
  const serviceKey = readEnv('SUPABASE_SERVICE_ROLE_KEY');

  if (!url || !serviceKey) {
    const err = new Error(
      'Database credentials are not configured on the server.',
    ) as Error & { status?: number };
    err.status = 503;
    throw err;
  }

  cachedAdminClient = createClient(url, serviceKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });

  return cachedAdminClient;
}

/**
 * Returns a lazy server-side Supabase client configured with SUPABASE_ANON_KEY
 * for user sign-up / sign-in flows. Falls back to the service role key if anon is unset.
 */
export function getSupabaseAuthClient(): SupabaseClient {
  if (cachedAuthClient) return cachedAuthClient;

  const url = readEnv('SUPABASE_URL');
  const anonKey = readEnv('SUPABASE_ANON_KEY') || readEnv('SUPABASE_SERVICE_ROLE_KEY');

  if (!url || !anonKey) {
    const err = new Error(
      'Database authentication credentials are not configured on the server.',
    ) as Error & { status?: number };
    err.status = 503;
    throw err;
  }

  cachedAuthClient = createClient(url, anonKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });

  return cachedAuthClient;
}

/**
 * Express middleware that verifies the caller's Supabase Auth Bearer JWT
 * on every protected backend database route.
 */
export async function requireSupabaseUser(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
): Promise<void> {
  if (!isSupabaseConfigured()) {
    res.status(503).json({ error: 'Database is not configured on the server yet.' });
    return;
  }

  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    res.status(401).json({ error: 'Missing authentication token.' });
    return;
  }

  try {
    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase.auth.getUser(token);
    if (error || !data?.user?.id) {
      res.status(401).json({ error: 'Invalid or expired session.' });
      return;
    }

    req.userId = data.user.id;
    req.userEmail = data.user.email || '';
    next();
  } catch {
    res.status(503).json({ error: 'Could not verify session right now.' });
  }
}
