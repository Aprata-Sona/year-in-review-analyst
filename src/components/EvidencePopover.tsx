import { X } from 'lucide-react';
import type { EntryItem } from '../types';

interface EvidencePopoverProps {
  evidenceId: string | null;
  entry: EntryItem | null;
  onClose: () => void;
}

export function EvidencePopover({ evidenceId, entry, onClose }: EvidencePopoverProps) {
  if (!evidenceId) return null;

  return (
    <div
      role="dialog"
      aria-label="Evidence details"
      className="no-print fixed left-3 right-3 bottom-[calc(14px+env(safe-area-inset-bottom,0px))] z-40 mx-auto max-w-xl rounded-xl border border-[var(--ac)] bg-[var(--sf)] p-4 shadow-2xl section-enter"
    >
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--mut)]">
            <span className="font-mono-num font-semibold text-[var(--ac)]">{evidenceId}</span>
            {entry && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono-num">{entry.date || 'undated'}</span>
                <span aria-hidden="true">·</span>
                <span className="truncate max-w-[200px]">{entry.src}</span>
                {entry.priv && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-medium text-[var(--ac)]">Private</span>
                  </>
                )}
              </>
            )}
          </div>
          <p className="mt-2 text-sm leading-relaxed text-[var(--ink)]">
            {entry ? entry.text : `${evidenceId} was not found in your current entries.`}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close evidence"
          className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[var(--bd)] text-[var(--mut)] hover:text-[var(--ink)] hover:border-[var(--ac)] transition cursor-pointer"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
