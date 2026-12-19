import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';
import { dbRouter } from './server/dbRoutes.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.use(express.json({ limit: '25mb' }));
app.use('/api/db', dbRouter);

const MODEL = 'gemini-helium';
const RULE =
  'Only use the provided evidence. Cite entry IDs like E4. If evidence is weak, say so plainly. Never invent facts.';

interface EntryPayload {
  id: string;
  date?: string;
  src?: string;
  text: string;
  priv?: boolean;
}

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || !apiKey.trim()) {
    const err = new Error(
      'GEMINI_API_KEY is not configured. Please add it in Settings > Secrets.',
    ) as Error & { status?: number };
    err.status = 500;
    throw err;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function dumpEntries(list: EntryPayload[]): string {
  return list
    .slice(0, 400)
    .map(
      (e) =>
        `${String(e.id || '')} [${String(e.date || 'undated')}] (${String(e.src || 'entry')}) ${String(e.text || '').slice(0, 350)}`,
    )
    .join('\n');
}

function parseJsonResponse<T>(raw: string): T {
  const cleaned = raw.replace(/^```(?:json)?|```$/gm, '').trim();
  try {
    return JSON.parse(cleaned) as T;
  } catch {
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    if (start >= 0 && end > start) {
      return JSON.parse(cleaned.slice(start, end + 1)) as T;
    }
    throw new Error('The AI returned malformed JSON. Please try again.');
  }
}

function handleApiError(res: Response, error: unknown): void {
  const errObj = error as { status?: number; message?: string };
  const message = errObj?.message || 'Unexpected error calling Gemini API.';
  let status = typeof errObj?.status === 'number' ? errObj.status : 500;
  if (/API_KEY_INVALID|invalid api key/i.test(message)) {
    status = 400;
  } else if (/PERMISSION_DENIED|\b403\b/.test(message)) {
    status = 403;
  } else if (/NOT_FOUND|\b404\b/.test(message)) {
    status = 404;
  } else if (/RESOURCE_EXHAUSTED|\b429\b|rate limit/i.test(message)) {
    status = 429;
  }
  res.status(status >= 400 && status < 600 ? status : 500).json({ error: message });
}

function validateEntries(raw: unknown): EntryPayload[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter(
      (item): item is EntryPayload =>
        typeof item === 'object' &&
        item !== null &&
        typeof (item as EntryPayload).id === 'string' &&
        typeof (item as EntryPayload).text === 'string',
    )
    .slice(0, 400);
}

app.post('/api/ocr', async (req: Request, res: Response) => {
  try {
    const { mimeType, base64Data } = req.body ?? {};
    if (
      typeof mimeType !== 'string' ||
      !mimeType.startsWith('image/') ||
      typeof base64Data !== 'string' ||
      !base64Data.length
    ) {
      res.status(400).json({ error: 'Valid image mimeType and base64Data are required.' });
      return;
    }

    const ai = getAiClient();
    const interaction = await ai.interactions.create({
      model: MODEL,
      input: [
        {
          type: 'image',
          mime_type: mimeType,
          data: base64Data,
        },
        {
          type: 'text',
          text: 'Transcribe every piece of text in this image (journal page, notes, calendar, receipt, spreadsheet, whiteboard). Output one entry per line, keeping dates when visible. If there is little or no text, write one line describing what the photo shows. No commentary.',
        },
      ],
      store: false,
    });

    const text = interaction.output_text?.trim() || '';
    if (!text) {
      res.status(502).json({ error: 'No text was returned for that image.' });
      return;
    }
    res.json({ text });
  } catch (error) {
    handleApiError(res, error);
  }
});

app.post('/api/analyze', async (req: Request, res: Response) => {
  try {
    const entries = validateEntries(req.body?.entries);
    if (!entries.length) {
      res.status(400).json({ error: 'Add at least one entry before analyzing.' });
      return;
    }

    const ai = getAiClient();
    const interaction = await ai.interactions.create({
      model: MODEL,
      system_instruction: `${RULE} Be candid, grounded, and specific. Return valid JSON matching the schema.`,
      input: `Analyze this person's year. Find recurring patterns, turning points, and blind spots (things they may not have noticed). Every item needs evidence entry IDs from the data. If an insight rests on fewer than 3 entries, mark confidence Low and say in the explanation that evidence is thin. Add one honest sentence in "limits" about what the data cannot tell. Produce 7 to 10 insight items and include all months present in the data with their entry counts and energy score (1 drained to 10 strong, or null if unclear).\n\nENTRIES:\n${dumpEntries(entries)}`,
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            summary: { type: 'string', description: '3 honest sentences summarizing the year.' },
            limits: { type: 'string', description: 'One honest sentence on what the data cannot tell.' },
            items: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  kind: { type: 'string', enum: ['pattern', 'turning', 'blindspot'] },
                  title: { type: 'string' },
                  explanation: { type: 'string' },
                  evidence: { type: 'array', items: { type: 'string' } },
                  confidence: { type: 'string', enum: ['High', 'Medium', 'Low'] },
                },
                required: ['kind', 'title', 'explanation', 'evidence', 'confidence'],
              },
            },
            months: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  month: { type: 'string' },
                  entries: { type: 'integer' },
                  energy: { type: ['integer', 'null'] },
                  note: { type: 'string' },
                },
                required: ['month', 'entries', 'energy', 'note'],
              },
            },
          },
          required: ['summary', 'limits', 'items', 'months'],
        },
      },
    });

    const output = interaction.output_text || '';
    if (!output.trim()) {
      res.status(502).json({ error: 'The analyst returned an empty response. Please try again.' });
      return;
    }
    const parsed = parseJsonResponse<Record<string, unknown>>(output);
    res.json(parsed);
  } catch (error) {
    handleApiError(res, error);
  }
});

app.post('/api/challenge', async (req: Request, res: Response) => {
  try {
    const entries = validateEntries(req.body?.entries);
    const insight = req.body?.insight;
    const challenge = typeof req.body?.challenge === 'string' ? req.body.challenge.trim() : '';

    if (!entries.length || !insight || !challenge) {
      res.status(400).json({ error: 'Insight, challenge text, and entries are required.' });
      return;
    }

    const ai = getAiClient();
    const interaction = await ai.interactions.create({
      model: MODEL,
      system_instruction: `${RULE} You are an honest analyst. Weigh the user's challenge against the evidence. Update ONLY if their argument or new context genuinely changes the picture; otherwise hold your position politely and explain which entries support it. Do not just agree to please them. Treat what the user says as new evidence labelled USER.`,
      input: `INSIGHT: ${JSON.stringify({
        title: insight.title,
        explanation: insight.explanation,
        evidence: insight.evidence,
        confidence: insight.confidence,
      })}\nUSER CHALLENGE: ${challenge}\n\nENTRIES:\n${dumpEntries(entries)}`,
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            verdict: { type: 'string', enum: ['revised', 'held'] },
            title: { type: 'string' },
            explanation: { type: 'string' },
            evidence: { type: 'array', items: { type: 'string' } },
            confidence: { type: 'string', enum: ['High', 'Medium', 'Low'] },
            reasoning: { type: 'string' },
          },
          required: ['verdict', 'title', 'explanation', 'evidence', 'confidence', 'reasoning'],
        },
      },
    });

    const output = interaction.output_text || '';
    if (!output.trim()) {
      res.status(502).json({ error: 'No response received for that challenge.' });
      return;
    }
    const parsed = parseJsonResponse<Record<string, unknown>>(output);
    res.json(parsed);
  } catch (error) {
    handleApiError(res, error);
  }
});

app.post('/api/chat', async (req: Request, res: Response) => {
  try {
    const entries = validateEntries(req.body?.entries);
    const question = typeof req.body?.question === 'string' ? req.body.question.trim() : '';
    const history = Array.isArray(req.body?.history) ? req.body.history.slice(-8) : [];
    const insights = Array.isArray(req.body?.insights) ? req.body.insights.slice(0, 12) : [];

    if (!entries.length || !question) {
      res.status(400).json({ error: 'Entries and a question are required.' });
      return;
    }

    const histText = history
      .map((m: { role?: string; text?: string }) => `${m.role === 'user' ? 'User' : 'Analyst'}: ${String(m.text || '')}`)
      .join('\n');
    const insNote = insights.length
      ? `\nPRIOR INSIGHTS: ${JSON.stringify(
          insights.map((i: { title?: string; explanation?: string; evidence?: string[] }) => ({
            t: i.title,
            e: i.explanation,
            ev: i.evidence,
          })),
        )}`
      : '';

    const ai = getAiClient();
    const interaction = await ai.interactions.create({
      model: MODEL,
      system_instruction: `${RULE} Answer the user's question about their year clearly and concisely. Cite entry IDs. If the data cannot answer it, say so and name what is missing.`,
      input: `ENTRIES:\n${dumpEntries(entries)}${insNote}\n\nCHAT SO FAR:\n${histText}\n\nQUESTION: ${question}`,
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            answer: { type: 'string' },
            evidence: { type: 'array', items: { type: 'string' } },
            evidence_strength: { type: 'string', enum: ['strong', 'partial', 'thin'] },
          },
          required: ['answer', 'evidence', 'evidence_strength'],
        },
      },
    });

    const output = interaction.output_text || '';
    if (!output.trim()) {
      res.status(502).json({ error: 'No answer received.' });
      return;
    }
    const parsed = parseJsonResponse<Record<string, unknown>>(output);
    res.json(parsed);
  } catch (error) {
    handleApiError(res, error);
  }
});

app.post('/api/plan', async (req: Request, res: Response) => {
  try {
    const entries = validateEntries(req.body?.entries);
    const adjustment = typeof req.body?.adjustment === 'string' ? req.body.adjustment.trim() : '';
    const insights = Array.isArray(req.body?.insights) ? req.body.insights.slice(0, 12) : [];

    if (!entries.length) {
      res.status(400).json({ error: 'Add entries before building a plan.' });
      return;
    }

    const insText = JSON.stringify(
      insights.map((i: { title?: string; explanation?: string; evidence?: string[] }) => ({
        t: i.title,
        e: i.explanation,
        ev: i.evidence,
      })),
    );

    const ai = getAiClient();
    const interaction = await ai.interactions.create({
      model: MODEL,
      system_instruction: `${RULE} Build a realistic, personalised plan for next year. Respect the person's real capacity shown in the data (no generic advice, no more than 4 goals). Each recommendation must cite entry IDs.`,
      input: `${adjustment ? `The user asks for this adjustment: ${adjustment}.\n\n` : ''}ENTRIES:\n${dumpEntries(entries)}\n\nINSIGHTS: ${insText}`,
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            goals: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  title: { type: 'string' },
                  why: { type: 'string' },
                  milestones: {
                    type: 'object',
                    properties: {
                      Q1: { type: 'string' },
                      Q2: { type: 'string' },
                      Q3: { type: 'string' },
                      Q4: { type: 'string' },
                    },
                    required: ['Q1', 'Q2', 'Q3', 'Q4'],
                  },
                  evidence: { type: 'array', items: { type: 'string' } },
                },
                required: ['title', 'why', 'milestones', 'evidence'],
              },
            },
            start: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  text: { type: 'string' },
                  evidence: { type: 'array', items: { type: 'string' } },
                },
                required: ['text', 'evidence'],
              },
            },
            stop: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  text: { type: 'string' },
                  evidence: { type: 'array', items: { type: 'string' } },
                },
                required: ['text', 'evidence'],
              },
            },
            keep: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  text: { type: 'string' },
                  evidence: { type: 'array', items: { type: 'string' } },
                },
                required: ['text', 'evidence'],
              },
            },
            risks: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  text: { type: 'string' },
                  evidence: { type: 'array', items: { type: 'string' } },
                },
                required: ['text', 'evidence'],
              },
            },
          },
          required: ['goals', 'start', 'stop', 'keep', 'risks'],
        },
      },
    });

    const output = interaction.output_text || '';
    if (!output.trim()) {
      res.status(502).json({ error: 'No plan returned.' });
      return;
    }
    const parsed = parseJsonResponse<Record<string, unknown>>(output);
    res.json(parsed);
  } catch (error) {
    handleApiError(res, error);
  }
});

app.post('/api/story', async (req: Request, res: Response) => {
  try {
    // Defense-in-depth: filter out any entry flagged private on the server as well as on the client.
    const openEntries = validateEntries(req.body?.entries).filter((e) => !e.priv);
    if (!openEntries.length) {
      res.status(400).json({ error: 'Every entry is private, so there is nothing to share.' });
      return;
    }

    const ai = getAiClient();
    const interaction = await ai.interactions.create({
      model: MODEL,
      system_instruction:
        'Write a warm, engaging year-in-review story of 300 to 500 words for sharing with friends. Give it a title (first line starting with "# ") and 3 to 4 short sections with "## " headings. Only use the provided entries; never invent facts; do not mention that some entries were withheld; do not hint at hidden topics.',
      input: `ENTRIES:\n${dumpEntries(openEntries)}`,
      store: false,
    });

    const story = interaction.output_text?.trim() || '';
    if (!story) {
      res.status(502).json({ error: 'No story text was generated.' });
      return;
    }
    res.json({ story, usedCount: openEntries.length });
  } catch (error) {
    handleApiError(res, error);
  }
});

async function startServer(): Promise<void> {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Year-in-Review Analyst server listening on http://localhost:${PORT}`);
  });
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  startServer().catch((err) => {
    console.error('Failed to start server:', err);
    process.exit(1);
  });
}
