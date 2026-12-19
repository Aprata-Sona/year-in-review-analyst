import { useState } from 'react';
import type { AnalysisResult, InsightItem } from '../types';
import { EvidenceChips } from './EvidenceChips';

interface InsightsTabProps {
  insights: AnalysisResult | null;
  analyzing: boolean;
  hasEntries: boolean;
  onSelectEvidence: (id: string) => void;
  onChallengeInsight: (index: number, argument: string) => Promise<void>;
  onGoToData: () => void;
}

const KIND_LABELS: Record<string, string> = {
  pattern: 'Pattern',
  turning: 'Turning point',
  blindspot: 'Blind spot',
};

const CONFIDENCE_CLASS: Record<string, string> = {
  High: 'text-[var(--ok)]',
  Medium: 'text-[var(--mut)]',
  Low: 'text-[var(--bad)]',
};

function InsightCard({
  item,
  index,
  onSelectEvidence,
  onChallengeInsight,
}: {
  item: InsightItem;
  index: number;
  onSelectEvidence: (id: string) => void;
  onChallengeInsight: (index: number, argument: string) => Promise<void>;
}) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  const handleSubmit = async () => {
    const trimmed = draft.trim();
    if (!trimmed) return;
    setBusy(true);
    setErr('');
    try {
      await onChallengeInsight(index, trimmed);
      setDraft('');
      setOpen(false);
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Could not submit challenge.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <article
      className={`surface-card p-6 ${item.rev ? 'surface-card-revised' : ''}`}
    >
      <div className="flex flex-wrap items-center gap-2 text-xs font-medium">
        <span className="text-[var(--ac)]">{KIND_LABELS[item.kind] || item.kind}</span>
        <span aria-hidden="true" className="text-[var(--mut)]">·</span>
        <span className={CONFIDENCE_CLASS[item.confidence] || 'text-[var(--mut)]'}>
          {item.confidence} confidence
        </span>
        {item.rev && (
          <>
            <span aria-hidden="true" className="text-[var(--mut)]">·</span>
            <span className="text-[var(--ac)]">Revised after challenge</span>
          </>
        )}
      </div>

      <h3 className="mt-2 text-lg font-bold text-[var(--ink)]">{item.title}</h3>
      <p className="mt-2 text-sm leading-relaxed text-[var(--ink)]/90 max-w-[68ch]">
        {item.explanation}
      </p>

      <div className="mt-3">
        <EvidenceChips
          ids={item.evidence}
          onSelect={onSelectEvidence}
          emptyLabel="No supporting entries cited. Treat as a weak guess."
        />
      </div>

      {item.reasoning && (
        <p className="mt-3 text-xs leading-relaxed text-[var(--mut)] border-t border-[var(--bd)] pt-2.5">
          <span className="font-medium text-[var(--ink)]/80">Reasoning: </span>
          {item.reasoning}
          {item.history && item.history.length > 0 && (
            <span className="block mt-1 italic">
              Earlier version: {item.history[item.history.length - 1]}
            </span>
          )}
        </p>
      )}

      <div className="mt-4">
        <button
          type="button"
          onClick={() => {
            setOpen((v) => !v);
            setErr('');
          }}
          className="inline-flex items-center rounded-lg border border-[var(--bd)] bg-transparent px-3.5 py-1.5 text-xs font-medium text-[var(--ac)] hover:border-[var(--ac)] hover:bg-[var(--acs)]/40 transition whitespace-nowrap cursor-pointer"
        >
          {open ? 'Cancel challenge' : 'Challenge this'}
        </button>
      </div>

      {open && (
        <div className="mt-3 space-y-2.5 pt-3 border-t border-[var(--bd)]">
          <textarea
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            aria-label="Your pushback"
            placeholder="Tell me what I got wrong or what context I am missing…"
            className="min-h-[78px] w-full rounded-lg border border-[var(--bd)] bg-[var(--bg)] p-3 text-sm text-[var(--ink)] placeholder:text-[var(--mut)]/70 focus:outline-none focus:ring-2 focus:ring-[var(--ac)]"
          />
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              disabled={busy || !draft.trim()}
              onClick={handleSubmit}
              className="rounded-lg bg-[var(--ac)] px-4 py-2 text-xs font-semibold text-[var(--bg)] hover:brightness-110 transition disabled:opacity-50 cursor-pointer whitespace-nowrap"
            >
              {busy ? 'Reconsidering…' : 'Send challenge'}
            </button>
            {err && <span className="text-xs font-medium text-[var(--bad)]">{err}</span>}
          </div>
        </div>
      )}
    </article>
  );
}

export function InsightsTab({
  insights,
  analyzing,
  hasEntries,
  onSelectEvidence,
  onChallengeInsight,
  onGoToData,
}: InsightsTabProps) {
  if (analyzing) {
    return (
      <div className="section-enter space-y-4">
        <div className="surface-card p-6 animate-pulse">
          <div className="h-6 w-48 rounded bg-[var(--bd)]" />
          <div className="mt-3 h-4 w-full rounded bg-[var(--bd)]/70" />
          <div className="mt-2 h-4 w-4/5 rounded bg-[var(--bd)]/70" />
        </div>
        <div className="surface-card p-6 animate-pulse">
          <div className="h-5 w-36 rounded bg-[var(--bd)]" />
          <div className="mt-4 flex items-end gap-3 h-24">
            {Array.from({ length: 8 }).map((_, i) => (
              <div
                key={i}
                className="flex-1 rounded-t bg-[var(--bd)]/60"
                style={{ height: `${32 + ((i * 19) % 58)}%` }}
              />
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (!insights) {
    return (
      <div className="section-enter surface-card p-8 text-center">
        <h2 className="text-xl font-bold text-[var(--ink)]">No insights yet</h2>
        <p className="mt-2 text-sm text-[var(--mut)] max-w-md mx-auto">
          {hasEntries
            ? 'Your entries are ready. Run the analysis on the Data tab to uncover patterns, turning points, and blind spots.'
            : 'Add your year’s notes or load the sample year first, then run the analysis.'}
        </p>
        <button
          type="button"
          onClick={onGoToData}
          className="mt-5 rounded-lg bg-[var(--ac)] px-5 py-2.5 text-sm font-semibold text-[var(--bg)] hover:brightness-110 transition cursor-pointer whitespace-nowrap"
        >
          Go to Data
        </button>
      </div>
    );
  }

  const maxEntries = Math.max(1, ...(insights.months || []).map((m) => m.entries || 0));

  return (
    <div className="section-enter space-y-5">
      <section className="surface-card p-6">
        <h2 className="text-2xl font-bold text-[var(--ink)]">Your year in short</h2>
        <p className="mt-2.5 text-sm sm:text-base leading-relaxed text-[var(--ink)] max-w-[70ch]">
          {insights.summary}
        </p>
        {insights.limits && (
          <p className="mt-3 border-t border-[var(--bd)] pt-3 text-xs leading-relaxed text-[var(--mut)]">
            <span className="font-medium text-[var(--ink)]/80">What this data cannot tell: </span>
            {insights.limits}
          </p>
        )}
      </section>

      {insights.months && insights.months.length > 0 && (
        <section className="surface-card p-6">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h3 className="text-lg font-bold text-[var(--ink)]">Month by month</h3>
            <p className="text-xs text-[var(--mut)]">
              Bar height: entry count · Number below: energy (1 drained to 10 strong)
            </p>
          </div>

          <div className="mt-5 flex items-end gap-2 overflow-x-auto pb-2 min-h-[144px]">
            {insights.months.map((m) => {
              const barHeight = Math.max(8, Math.round(((m.entries || 0) / maxEntries) * 86));
              return (
                <div
                  key={m.month}
                  title={m.note || `${m.month}: ${m.entries} entries`}
                  className="flex min-w-[46px] flex-1 flex-col items-center gap-1.5 text-center"
                >
                  <span className="font-mono-num text-[11px] text-[var(--mut)]">{m.entries}</span>
                  <div className="flex h-[88px] w-full items-end justify-center">
                    <div
                      className="bar-fill w-7 rounded-t-md"
                      style={{ height: `${barHeight}px` }}
                    />
                  </div>
                  <span className="text-xs font-medium text-[var(--ink)]">{m.month}</span>
                  <span className="font-mono-num text-xs font-semibold text-[var(--ac)]">
                    {m.energy == null ? '—' : m.energy}
                  </span>
                </div>
              );
            })}
          </div>

          {insights.months.some((m) => m.note) && (
            <div className="mt-4 flex flex-wrap gap-x-4 gap-y-1.5 border-t border-[var(--bd)] pt-3 text-xs text-[var(--mut)]">
              {insights.months
                .filter((m) => m.note)
                .map((m) => (
                  <span key={m.month}>
                    <strong className="font-medium text-[var(--ink)]">{m.month}:</strong> {m.note}
                  </span>
                ))}
            </div>
          )}
        </section>
      )}

      <div className="grid gap-4 md:grid-cols-2">
        {insights.items.map((item, idx) => (
          <InsightCard
            key={`${item.title}-${idx}`}
            item={item}
            index={idx}
            onSelectEvidence={onSelectEvidence}
            onChallengeInsight={onChallengeInsight}
          />
        ))}
      </div>
    </div>
  );
}
