import { useEffect, useRef, useState } from 'react';
import { Send } from 'lucide-react';
import type { ChatMessage } from '../types';
import { EvidenceChips } from './EvidenceChips';

const SUGGESTED_QUESTIONS = [
  'Which months drained me most, and why?',
  'What gave me energy this year?',
  'What am I not seeing about myself?',
  'Is there anything you cannot answer from my data?',
];

interface ChatTabProps {
  messages: ChatMessage[];
  loading: boolean;
  hasEntries: boolean;
  onAsk: (question: string) => void;
  onSelectEvidence: (id: string) => void;
}

export function ChatTab({
  messages,
  loading,
  hasEntries,
  onAsk,
  onSelectEvidence,
}: ChatTabProps) {
  const [input, setInput] = useState('');
  const endRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [messages.length, loading]);

  const submit = (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || loading) return;
    setInput('');
    onAsk(trimmed);
  };

  return (
    <section className="section-enter surface-card p-6">
      <h2 className="text-xl font-bold text-[var(--ink)]">Ask your year anything</h2>
      <p className="mt-1 text-sm text-[var(--mut)]">
        Every answer cites matching entries and tells you when evidence is thin.
      </p>

      <div className="mt-4 flex flex-wrap gap-2">
        {SUGGESTED_QUESTIONS.map((q) => (
          <button
            key={q}
            type="button"
            disabled={loading}
            onClick={() => submit(q)}
            className="rounded-lg border border-[var(--bd)] bg-[var(--bg)] px-3 py-1.5 text-xs font-medium text-[var(--ink)] hover:border-[var(--ac)] hover:text-[var(--ac)] transition cursor-pointer disabled:opacity-50"
          >
            {q}
          </button>
        ))}
      </div>

      <div
        aria-live="polite"
        className="mt-5 min-h-[220px] max-h-[440px] overflow-y-auto space-y-3 border-t border-b border-[var(--bd)] py-4"
      >
        {messages.length === 0 ? (
          <p className="py-8 text-center text-sm text-[var(--mut)]">
            {hasEntries
              ? 'Choose a suggested question above or ask anything about your year.'
              : 'Add data on the Data tab first so there is evidence to read.'}
          </p>
        ) : (
          messages.map((msg) => {
            const isUser = msg.role === 'user';
            return (
              <div
                key={msg.id}
                className={`max-w-[88%] rounded-xl px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap ${
                  isUser
                    ? 'ml-auto bg-[var(--acs)] text-[var(--ink)]'
                    : msg.isError
                      ? 'border border-[var(--bad)]/40 bg-[var(--bad)]/10 text-[var(--bad)]'
                      : 'border border-[var(--bd)] bg-[var(--sf)] text-[var(--ink)]'
                }`}
              >
                <p>{msg.text}</p>
                {!isUser && msg.evidenceStrength === 'thin' && (
                  <p className="mt-2 text-xs italic text-[var(--mut)]">
                    Evidence is thin here.
                  </p>
                )}
                {!isUser && msg.evidence && msg.evidence.length > 0 && (
                  <div className="mt-2.5">
                    <EvidenceChips ids={msg.evidence} onSelect={onSelectEvidence} />
                  </div>
                )}
              </div>
            );
          })
        )}

        {loading && (
          <div className="max-w-[70%] rounded-xl border border-[var(--bd)] bg-[var(--sf)] px-4 py-3 text-sm text-[var(--mut)]">
            Checking your entries…
          </div>
        )}
        <div ref={endRef} />
      </div>

      <div className="mt-4 flex gap-2.5">
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') submit(input);
          }}
          aria-label="Your question"
          placeholder="Which months drained me most, and why?"
          className="flex-1 rounded-lg border border-[var(--bd)] bg-[var(--bg)] px-3.5 py-2.5 text-sm text-[var(--ink)] placeholder:text-[var(--mut)]/70 focus:outline-none focus:ring-2 focus:ring-[var(--ac)]"
        />
        <button
          type="button"
          disabled={loading || !input.trim()}
          onClick={() => submit(input)}
          className="inline-flex items-center gap-2 rounded-lg bg-[var(--ac)] px-4 py-2.5 text-sm font-semibold text-[var(--bg)] hover:brightness-110 transition disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Send className="h-4 w-4" />
          Ask
        </button>
      </div>
    </section>
  );
}
