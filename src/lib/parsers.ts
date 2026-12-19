import type { EntryItem } from '../types';
import { MONTHS } from './seasons';

export const SAMPLE_YEAR_LINES = [
  '2026-01-06 Back from break. Set goal: ship the mobile app by June. Feeling motivated.',
  '2026-01-22 Team standup ran 3 hours over deadlines. Skipped gym again.',
  '2026-02-03 Slept badly all week. Two late-night releases. Coffee x6 per day.',
  '2026-02-14 Dinner with Priya, best evening in weeks.',
  '2026-02-27 Expense: $480 on takeout this month, no cooking at all.',
  "2026-03-05 Dad was admitted to hospital. Can't focus on work. Private family matter.",
  '2026-03-12 Missed sprint review. Manager asked if all is ok. Said yes.',
  '2026-03-30 Therapy session: talked about burnout and saying no.',
  '2026-04-09 Dad home and recovering. Slept 8 hours for the first time in a month.',
  '2026-04-20 Started morning walks, 5 days in a row. Mood clearly better.',
  '2026-05-08 App beta launched! Team celebrated. Huge energy.',
  '2026-05-25 Calendar: 14 meetings this week, 2 hours of focused work total.',
  '2026-06-02 Missed the June deadline. Slipped to July, scope kept growing.',
  '2026-06-19 Argued with cofounder about scope. Felt resentful.',
  '2026-07-11 App shipped, 1,200 signups in week one.',
  '2026-07-28 Took 5 days off at the lake. No laptop. Recharged.',
  '2026-08-15 Back to work, inbox overwhelming. Walks stopped again.',
  '2026-09-04 Promoted to team lead. Excited but nervous about managing friends.',
  '2026-09-21 Gym 3x/week since the promotion. Cooking again.',
  '2026-10-10 Three people quit the team. Lots of firefighting.',
  '2026-10-29 Worked weekends 4 weeks in a row. Short-tempered with Priya.',
  '2026-11-16 Retro: we promise too much and say no too rarely.',
  '2026-12-05 Quiet month. Planning next year. Want fewer commitments.',
  '2026-12-14 Priya and I booked a trip for February.',
];

export function extractDate(text: string): string {
  const iso = text.match(/(20\d\d)[-/](\d\d)[-/](\d\d)/);
  if (iso) {
    return `${iso[1]}-${iso[2]}-${iso[3]}`;
  }
  const named = text.match(
    /\b(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\.?\s+(\d{1,2})\b/i,
  );
  if (named) {
    const idx = MONTHS.findIndex((m) => m.toLowerCase() === named[1].toLowerCase().slice(0, 3));
    if (idx >= 0) {
      return `2026-${String(idx + 1).padStart(2, '0')}-${named[2].padStart(2, '0')}`;
    }
  }
  return '';
}

function splitCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

function parseCsvRows(content: string): string[] {
  const lines = content.split(/\r?\n/).filter((l) => l.trim());
  if (lines.length < 2) return lines;
  const headers = splitCsvLine(lines[0]);
  return lines.slice(1).map((row) => {
    const cols = splitCsvLine(row);
    return headers.map((h, i) => `${h}: ${cols[i] ?? ''}`).join('; ');
  });
}

function parseIcsEvents(content: string): string[] {
  const chunks = content.split('BEGIN:VEVENT').slice(1);
  return chunks.map((chunk) => {
    const grab = (key: string) =>
      (chunk.match(new RegExp(`${key}[^:\\n]*:(.*)`))?.[1] || '').trim();
    const rawDate = grab('DTSTART');
    const datePrefix =
      rawDate.length >= 8
        ? `${rawDate.slice(0, 4)}-${rawDate.slice(4, 6)}-${rawDate.slice(6, 8)}`
        : '';
    const summary = grab('SUMMARY');
    const description = grab('DESCRIPTION');
    return `${datePrefix} ${summary} ${description}`.trim();
  });
}

function parseJsonRows(content: string): string[] {
  try {
    const parsed: unknown = JSON.parse(content);
    let list: unknown[] = [];
    if (Array.isArray(parsed)) {
      list = parsed;
    } else if (parsed && typeof parsed === 'object') {
      const vals = Object.values(parsed as Record<string, unknown>);
      list = vals.flatMap((v) => (Array.isArray(v) ? v : [v]));
    } else {
      list = [parsed];
    }
    return list.map((item) => {
      if (typeof item === 'string') return item;
      if (item && typeof item === 'object') {
        return Object.entries(item as Record<string, unknown>)
          .map(([k, v]) => `${k}: ${typeof v === 'object' ? JSON.stringify(v) : String(v)}`)
          .join('; ');
      }
      return String(item);
    });
  } catch {
    return [content];
  }
}

export function ingestContent(
  fileName: string,
  content: string,
  startingNextId: number,
): { entries: EntryItem[]; nextId: number } {
  const lower = fileName.toLowerCase();
  let rawLines: string[] = [];

  if (lower.endsWith('.csv')) {
    rawLines = parseCsvRows(content);
  } else if (lower.endsWith('.ics')) {
    rawLines = parseIcsEvents(content);
  } else if (lower.endsWith('.json')) {
    rawLines = parseJsonRows(content);
  } else {
    rawLines = content.split(/\n+/);
  }

  let nextId = startingNextId;
  const entries: EntryItem[] = [];
  for (const line of rawLines) {
    const trimmed = line.trim();
    if (trimmed.length < 3) continue;
    nextId += 1;
    entries.push({
      id: `E${nextId}`,
      date: extractDate(trimmed),
      src: fileName,
      text: trimmed,
      priv: false,
    });
  }

  return { entries, nextId };
}

export function buildSampleEntries(): { entries: EntryItem[]; nextId: number } {
  return ingestContent('sample-journal.txt', SAMPLE_YEAR_LINES.join('\n'), 0);
}

export function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      const comma = result.indexOf(',');
      resolve(comma >= 0 ? result.slice(comma + 1) : result);
    };
    reader.onerror = () => reject(new Error('Could not read the selected file.'));
    reader.readAsDataURL(file);
  });
}
