import { useState } from 'react';
import type { PlanNoteItem, PlanResult } from '../types';
import { EvidenceChips } from './EvidenceChips';

interface PlanTabProps {
  plan: PlanResult | null;
  loading: boolean;
  status: { text: string; isError: boolean };
  hasEntries: boolean;
  onBuildPlan: (adjustment: string) => void;
  onSelectEvidence: (id: string) => void;
}

function PlanListCard({
  title,
  items,
  onSelectEvidence,
}: {
  title: string;
  items: PlanNoteItem[];
  onSelectEvidence: (id: string) => void;
}) {
  return (
    <article className="surface-card p-5">
      <h3 className="text-base font-bold text-[var(--ink)]">{title}</h3>
      <ul className="mt-3 space-y-3">
        {items.length === 0 ? (
          <li className="text-xs text-[var(--mut)]">None suggested.</li>
        ) : (
          items.map((item, idx) => (
            <li key={idx} className="space-y-1.5 border-t border-[var(--bd)]/70 first:border-t-0 first:pt-0 pt-2.5">
              <p className="text-sm leading-relaxed text-[var(--ink)]">{item.text}</p>
              <EvidenceChips ids={item.evidence} onSelect={onSelectEvidence} />
            </li>
          ))
        )}
      </ul>
    </article>
  );
}

export function PlanTab({
  plan,
  loading,
  status,
  hasEntries,
  onBuildPlan,
  onSelectEvidence,
}: PlanTabProps) {
  const [adjustment, setAdjustment] = useState('');

  return (
    <div className="section-enter space-y-5">
      <section className="surface-card p-6">
        <h2 className="text-xl font-bold text-[var(--ink)]">Year-ahead plan</h2>
        <p className="mt-1 text-sm text-[var(--mut)]">
          A realistic plan grounded in your actual capacity, with quarterly milestones and evidence.
        </p>

        <div className="mt-4 flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            disabled={loading || !hasEntries}
            onClick={() => onBuildPlan('')}
            className="rounded-lg bg-[var(--ac)] px-4 py-2 text-sm font-semibold text-[var(--bg)] hover:brightness-110 transition disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
          >
            {loading ? 'Planning…' : 'Build my plan'}
          </button>

          <input
            type="text"
            value={adjustment}
            onChange={(e) => setAdjustment(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && hasEntries && !loading) {
                onBuildPlan(adjustment.trim());
              }
            }}
            aria-label="Plan adjustment"
            placeholder="Adjust: lighter, more realistic, focus on health…"
            className="flex-1 min-w-[220px] rounded-lg border border-[var(--bd)] bg-[var(--bg)] px-3.5 py-2 text-sm text-[var(--ink)] placeholder:text-[var(--mut)]/70 focus:outline-none focus:ring-2 focus:ring-[var(--ac)]"
          />

          <button
            type="button"
            disabled={loading || !hasEntries}
            onClick={() => onBuildPlan(adjustment.trim())}
            className="rounded-lg border border-[var(--bd)] bg-[var(--sf)] px-4 py-2 text-sm font-medium text-[var(--ink)] hover:border-[var(--ac)] transition disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
          >
            Regenerate
          </button>
        </div>

        {status.text && (
          <p
            role="status"
            className={`mt-2.5 text-xs font-medium ${
              status.isError ? 'text-[var(--bad)]' : 'text-[var(--mut)]'
            }`}
          >
            {status.text}
          </p>
        )}
      </section>

      {plan && (
        <div className="space-y-5">
          <section className="surface-card p-6">
            <h3 className="text-lg font-bold text-[var(--ink)]">Goals</h3>
            <div className="mt-4 grid gap-4 md:grid-cols-2">
              {(plan.goals || []).map((goal, idx) => (
                <div
                  key={idx}
                  className="border-t border-[var(--bd)] pt-4 space-y-2"
                >
                  <div className="flex items-baseline gap-2">
                    <span className="font-mono-num text-xs font-semibold text-[var(--ac)]">
                      0{idx + 1}.
                    </span>
                    <h4 className="font-display text-base font-bold text-[var(--ink)]">
                      {goal.title}
                    </h4>
                  </div>
                  <p className="text-sm text-[var(--ink)]/90 leading-relaxed">{goal.why}</p>
                  <dl className="mt-2 grid grid-cols-1 gap-1.5 text-xs text-[var(--mut)]">
                    {(['Q1', 'Q2', 'Q3', 'Q4'] as const).map((quarter) => (
                      <div key={quarter} className="grid grid-cols-[28px_1fr] gap-2">
                        <dt className="font-mono-num font-semibold text-[var(--ink)]">{quarter}</dt>
                        <dd>{goal.milestones?.[quarter] || '—'}</dd>
                      </div>
                    ))}
                  </dl>
                  <div className="pt-1">
                    <EvidenceChips ids={goal.evidence} onSelect={onSelectEvidence} />
                  </div>
                </div>
              ))}
            </div>
          </section>

          <div className="grid gap-4 md:grid-cols-3">
            <PlanListCard title="Start" items={plan.start || []} onSelectEvidence={onSelectEvidence} />
            <PlanListCard title="Stop" items={plan.stop || []} onSelectEvidence={onSelectEvidence} />
            <PlanListCard title="Keep" items={plan.keep || []} onSelectEvidence={onSelectEvidence} />
          </div>

          <PlanListCard
            title="Risks to watch"
            items={plan.risks || []}
            onSelectEvidence={onSelectEvidence}
          />
        </div>
      )}
    </div>
  );
}
