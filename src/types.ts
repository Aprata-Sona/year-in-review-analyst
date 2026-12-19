export type TabId = 'data' | 'insights' | 'chat' | 'plan' | 'story';

export type SeasonKey = 'spring' | 'summer' | 'autumn' | 'winter';

export type AnimeStyle = 'off' | 'shojo' | 'shonen' | 'neon';

export interface EntryItem {
  id: string;
  date: string;
  src: string;
  text: string;
  priv: boolean;
}

export type InsightKind = 'pattern' | 'turning' | 'blindspot';
export type ConfidenceLevel = 'High' | 'Medium' | 'Low';

export interface InsightItem {
  kind: InsightKind;
  title: string;
  explanation: string;
  evidence: string[];
  confidence: ConfidenceLevel;
  reasoning?: string;
  rev?: boolean;
  history?: string[];
}

export interface MonthStat {
  month: string;
  entries: number;
  energy: number | null;
  note: string;
}

export interface AnalysisResult {
  summary: string;
  limits: string;
  items: InsightItem[];
  months: MonthStat[];
}

export interface ChallengeResponse {
  verdict: 'revised' | 'held';
  title: string;
  explanation: string;
  evidence: string[];
  confidence: ConfidenceLevel;
  reasoning: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  evidence?: string[];
  evidenceStrength?: 'strong' | 'partial' | 'thin';
  isError?: boolean;
}

export interface PlanGoal {
  title: string;
  why: string;
  milestones: {
    Q1: string;
    Q2: string;
    Q3: string;
    Q4: string;
  };
  evidence: string[];
}

export interface PlanNoteItem {
  text: string;
  evidence: string[];
}

export interface PlanResult {
  goals: PlanGoal[];
  start: PlanNoteItem[];
  stop: PlanNoteItem[];
  keep: PlanNoteItem[];
  risks: PlanNoteItem[];
}

export interface UserSession {
  email: string;
  name: string;
  isGuest?: boolean;
}

export interface WorkspaceSnapshot {
  entries: EntryItem[];
  nextId: number;
  insights: AnalysisResult | null;
  chat: ChatMessage[];
  plan: PlanResult | null;
  story: string;
  storyUsedCount: number | null;
}
