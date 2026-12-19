import { useState } from 'react';
import { Copy, Download, Printer, Check } from 'lucide-react';

interface StoryTabProps {
  totalEntries: number;
  privateEntries: number;
  story: string;
  loading: boolean;
  status: { text: string; isError: boolean };
  onWriteStory: () => void;
}

export function StoryTab({
  totalEntries,
  privateEntries,
  story,
  loading,
  status,
  onWriteStory,
}: StoryTabProps) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    if (!story) return;
    try {
      await navigator.clipboard.writeText(story);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Fallback: user can select manually
    }
  };

  const handleDownload = () => {
    if (!story) return;
    const blob = new Blob([story], { type: 'text/markdown' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'year-in-review.md';
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1500);
  };

  const handlePrint = () => {
    if (!story) return;
    window.print();
  };

  const openCount = totalEntries - privateEntries;
  const blocks = story
    .split(/\n+/)
    .map((line) => line.trim())
    .filter(Boolean);

  return (
    <section className="section-enter print-story-root surface-card p-6 sm:p-8">
      <div className="no-print">
        <h2 className="text-xl font-bold text-[var(--ink)]">Shareable story</h2>
        <p className="mt-1 text-sm text-[var(--mut)] tabular-nums">
          {totalEntries === 0
            ? 'Add data on the Data tab first.'
            : `${privateEntries} of ${totalEntries} entries are private and will be excluded (${openCount} shared).`}
        </p>

        <div className="mt-4 flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            disabled={loading || totalEntries === 0 || openCount === 0}
            onClick={onWriteStory}
            className="rounded-lg bg-[var(--ac)] px-4 py-2 text-sm font-semibold text-[var(--bg)] hover:brightness-110 transition disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
          >
            {loading ? 'Writing…' : 'Write my story'}
          </button>

          <button
            type="button"
            disabled={!story}
            onClick={handleCopy}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--bd)] bg-[var(--sf)] px-3.5 py-2 text-sm font-medium text-[var(--ink)] hover:border-[var(--ac)] transition disabled:opacity-45 whitespace-nowrap shrink-0 cursor-pointer"
          >
            {copied ? <Check className="h-4 w-4 text-[var(--ok)]" /> : <Copy className="h-4 w-4" />}
            {copied ? 'Copied' : 'Copy'}
          </button>

          <button
            type="button"
            disabled={!story}
            onClick={handleDownload}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--bd)] bg-[var(--sf)] px-3.5 py-2 text-sm font-medium text-[var(--ink)] hover:border-[var(--ac)] transition disabled:opacity-45 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="h-4 w-4" />
            Download .md
          </button>

          <button
            type="button"
            disabled={!story}
            onClick={handlePrint}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--bd)] bg-[var(--sf)] px-3.5 py-2 text-sm font-medium text-[var(--ink)] hover:border-[var(--ac)] transition disabled:opacity-45 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Printer className="h-4 w-4" />
            Print / Save as PDF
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
      </div>

      {story && (
        <article className="mt-6 border-t border-[var(--bd)] pt-6 max-w-[68ch] space-y-4">
          {blocks.map((line, idx) => {
            if (line.startsWith('# ')) {
              return (
                <h2
                  key={idx}
                  className="font-display text-2xl sm:text-3xl font-extrabold text-[var(--ink)] leading-tight"
                >
                  {line.replace(/^#\s+/, '')}
                </h2>
              );
            }
            if (line.startsWith('## ')) {
              return (
                <h3
                  key={idx}
                  className="font-display text-lg font-bold text-[var(--ink)] pt-2"
                >
                  {line.replace(/^##+\s+/, '')}
                </h3>
              );
            }
            return (
              <p key={idx} className="text-[15px] leading-relaxed text-[var(--ink)]/95">
                {line}
              </p>
            );
          })}
        </article>
      )}
    </section>
  );
}
