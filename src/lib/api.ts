import type {
  AnalysisResult,
  ChallengeResponse,
  ChatMessage,
  EntryItem,
  InsightItem,
  PlanResult,
} from '../types';

async function postJson<T>(url: string, body: unknown): Promise<T> {
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });

  let payload: { error?: string } & Record<string, unknown> = {};
  try {
    payload = (await response.json()) as { error?: string } & Record<string, unknown>;
  } catch {
    // Non-JSON response fallback
  }

  if (!response.ok) {
    throw new Error(
      payload?.error || `Request failed (${response.status}). Please try again.`,
    );
  }

  return payload as T;
}

export async function transcribeImage(mimeType: string, base64Data: string): Promise<string> {
  const data = await postJson<{ text: string }>('/api/ocr', { mimeType, base64Data });
  return data.text;
}

export async function analyzeYear(entries: EntryItem[]): Promise<AnalysisResult> {
  return postJson<AnalysisResult>('/api/analyze', { entries });
}

export async function challengeInsight(
  insight: InsightItem,
  challenge: string,
  entries: EntryItem[],
): Promise<ChallengeResponse> {
  return postJson<ChallengeResponse>('/api/challenge', {
    insight,
    challenge,
    entries,
  });
}

export async function askAnalyst(
  question: string,
  entries: EntryItem[],
  history: ChatMessage[],
  insights: InsightItem[],
): Promise<{
  answer: string;
  evidence: string[];
  evidence_strength: 'strong' | 'partial' | 'thin';
}> {
  return postJson('/api/chat', {
    question,
    entries,
    history: history
      .filter((m) => !m.isError)
      .slice(-8)
      .map((m) => ({ role: m.role, text: m.text })),
    insights,
  });
}

export async function buildYearPlan(
  entries: EntryItem[],
  insights: InsightItem[],
  adjustment: string,
): Promise<PlanResult> {
  return postJson<PlanResult>('/api/plan', {
    entries,
    insights,
    adjustment,
  });
}

export async function generateShareStory(
  entries: EntryItem[],
): Promise<{ story: string; usedCount: number }> {
  // Always strip private entries before sending over the network.
  const openEntries = entries.filter((e) => !e.priv);
  return postJson('/api/story', { entries: openEntries });
}
