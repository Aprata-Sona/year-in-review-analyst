interface EvidenceChipsProps {
  ids?: string[];
  onSelect: (id: string) => void;
  emptyLabel?: string;
}

export function EvidenceChips({ ids, onSelect, emptyLabel }: EvidenceChipsProps) {
  if (!ids || ids.length === 0) {
    return emptyLabel ? (
      <p className="text-xs text-[var(--mut)]">{emptyLabel}</p>
    ) : null;
  }

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {ids.map((rawId) => {
        const id = String(rawId).trim();
        if (!id) return null;
        return (
          <button
            key={id}
            type="button"
            onClick={() => onSelect(id)}
            className="font-mono-num inline-flex items-center rounded-md px-2 py-0.5 text-xs font-medium bg-[var(--hl)] text-[#14202b] dark:text-[#f8fafc] border border-black/10 dark:border-white/15 hover:brightness-95 active:scale-95 transition whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--ac)] focus-visible:outline-offset-2"
            title={`View entry ${id}`}
          >
            {id}
          </button>
        );
      })}
    </div>
  );
}
