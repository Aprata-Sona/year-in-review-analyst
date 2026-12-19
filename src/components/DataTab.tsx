import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { Mic, Square, Upload, Trash2, Lock } from 'lucide-react';
import type { EntryItem } from '../types';
import { fileToBase64 } from '../lib/parsers';
import { transcribeImage } from '../lib/api';

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  0: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionErrorEventLike {
  error: string;
}

interface SpeechRecognitionInstanceLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onstart: (() => void) | null;
  onend: (() => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  start: () => void;
  stop: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionInstanceLike;

interface DataTabProps {
  entries: EntryItem[];
  isAuthenticated: boolean;
  onRequireLogin: (afterLogin?: () => void) => void;
  analyzing: boolean;
  analyzeStatus: { text: string; isError: boolean };
  onAddPasted: (text: string) => void;
  onIngestFile: (name: string, content: string) => number;
  onLoadSample: () => void;
  onClearAll: () => void;
  onTogglePrivate: (id: string, priv: boolean) => void;
  onDeleteEntry: (id: string) => void;
  onMarkKeywordPrivate: (keyword: string) => number;
  onAnalyze: () => void;
}

export function DataTab({
  entries,
  isAuthenticated,
  onRequireLogin,
  analyzing,
  analyzeStatus,
  onAddPasted,
  onIngestFile,
  onLoadSample,
  onClearAll,
  onTogglePrivate,
  onDeleteEntry,
  onMarkKeywordPrivate,
  onAnalyze,
}: DataTabProps) {
  const [pasteText, setPasteText] = useState('');
  const [keyword, setKeyword] = useState('');
  const [importStatus, setImportStatus] = useState<{ text: string; isError: boolean }>({
    text: '',
    isError: false,
  });
  const [dictating, setDictating] = useState(false);
  const [speechSupported, setSpeechSupported] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const recognitionRef = useRef<SpeechRecognitionInstanceLike | null>(null);
  const voiceErrorRef = useRef(false);

  useEffect(() => {
    const win = window as unknown as {
      SpeechRecognition?: SpeechRecognitionCtor;
      webkitSpeechRecognition?: SpeechRecognitionCtor;
    };
    setSpeechSupported(Boolean(win.SpeechRecognition || win.webkitSpeechRecognition));
    return () => {
      recognitionRef.current?.stop();
    };
  }, []);

  const privateCount = entries.filter((e) => e.priv).length;

  const handleAddClick = () => {
    if (!isAuthenticated) {
      onRequireLogin();
      return;
    }
    if (!pasteText.trim()) return;
    onAddPasted(pasteText);
    setPasteText('');
    setImportStatus({ text: 'Added pasted entries.', isError: false });
  };

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    if (!isAuthenticated) {
      e.target.value = '';
      onRequireLogin();
      return;
    }
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (!files.length) return;

    for (const file of files) {
      if (file.type.startsWith('image/')) {
        setImportStatus({ text: `Reading ${file.name}…`, isError: false });
        try {
          if (file.size > 15 * 1024 * 1024) {
            throw new Error('Image is over 15 MB. Please use a smaller image.');
          }
          const base64 = await fileToBase64(file);
          const transcribed = await transcribeImage(file.type, base64);
          const added = onIngestFile(file.name, transcribed);
          setImportStatus({
            text: `Read ${added} ${added === 1 ? 'entry' : 'entries'} from ${file.name}.`,
            isError: false,
          });
        } catch (err) {
          setImportStatus({
            text: err instanceof Error ? err.message : 'Could not read that image.',
            isError: true,
          });
        }
      } else {
        try {
          const text = await file.text();
          const added = onIngestFile(file.name, text);
          setImportStatus({
            text: `Imported ${added} ${added === 1 ? 'entry' : 'entries'} from ${file.name}.`,
            isError: false,
          });
        } catch {
          setImportStatus({ text: `Could not read ${file.name}.`, isError: true });
        }
      }
    }
  };

  const toggleDictation = () => {
    if (!isAuthenticated) {
      onRequireLogin();
      return;
    }
    if (dictating) {
      recognitionRef.current?.stop();
      return;
    }
    const win = window as unknown as {
      SpeechRecognition?: SpeechRecognitionCtor;
      webkitSpeechRecognition?: SpeechRecognitionCtor;
    };
    const Ctor = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!Ctor) return;

    voiceErrorRef.current = false;
    const rec = new Ctor();
    rec.lang = navigator.language || 'en-US';
    rec.continuous = true;
    rec.interimResults = true;

    rec.onresult = (event) => {
      let interim = '';
      let finals = '';
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const result = event.results[i];
        if (result.isFinal) {
          finals += `${result[0].transcript.trim()}\n`;
        } else {
          interim += result[0].transcript;
        }
      }
      if (finals) {
        setPasteText((prev) => `${prev}${prev && !prev.endsWith('\n') ? '\n' : ''}${finals}`);
      }
      setImportStatus({
        text: interim ? `Listening: ${interim}` : 'Listening…',
        isError: false,
      });
    };

    rec.onstart = () => setDictating(true);
    rec.onend = () => {
      setDictating(false);
      if (!voiceErrorRef.current) {
        setImportStatus({ text: '', isError: false });
      }
    };
    rec.onerror = (event) => {
      voiceErrorRef.current = true;
      setImportStatus({
        text:
          event.error === 'not-allowed'
            ? 'Microphone permission was declined. You can still type or upload files.'
            : `Voice input stopped (${event.error}).`,
        isError: true,
      });
    };

    recognitionRef.current = rec;
    rec.start();
  };

  const handleKeywordPrivacy = () => {
    if (!isAuthenticated) {
      onRequireLogin();
      return;
    }
    const trimmed = keyword.trim();
    if (!trimmed) return;
    const matched = onMarkKeywordPrivate(trimmed);
    setImportStatus({
      text: matched
        ? `Marked ${matched} matching ${matched === 1 ? 'entry' : 'entries'} as private.`
        : `No entries matched "${trimmed}".`,
      isError: false,
    });
    setKeyword('');
  };

  return (
    <div className="section-enter space-y-5">
      <section className="surface-card p-6">
        <h2 className="text-xl font-bold text-[var(--ink)]">Your data</h2>
        <p className="mt-1.5 text-sm text-[var(--mut)] max-w-3xl">
          Paste journal notes, calendar items, expense lines, or project logs (one entry per line
          works best), upload files (.txt, .md, .csv, .json, .ics), or add photos and screenshots of
          handwritten notes, receipts, and calendars.
        </p>

        <textarea
          value={pasteText}
          onFocus={(e) => {
            if (!isAuthenticated) {
              e.currentTarget.blur();
              onRequireLogin();
            }
          }}
          onChange={(e) => {
            if (!isAuthenticated) {
              onRequireLogin();
              return;
            }
            setPasteText(e.target.value);
          }}
          aria-label="Paste your data"
          placeholder="2026-01-14 Started the new job, felt energised…"
          className="mt-4 min-h-[132px] w-full rounded-lg border border-[var(--bd)] bg-[var(--bg)] p-3.5 text-sm text-[var(--ink)] placeholder:text-[var(--mut)]/70 focus:outline-none focus:ring-2 focus:ring-[var(--ac)]"
        />

        <div className="mt-3 flex flex-wrap items-center gap-2.5">
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept=".txt,.md,.csv,.json,.ics,image/*"
            onChange={handleFileChange}
            className="hidden"
            aria-label="Upload files or images"
          />

          <button
            type="button"
            onClick={handleAddClick}
            className="inline-flex items-center justify-center rounded-lg bg-[var(--ac)] px-4 py-2 text-sm font-semibold text-[var(--bg)] hover:brightness-110 active:translate-y-px transition whitespace-nowrap shrink-0 cursor-pointer"
          >
            Add pasted text
          </button>

          <button
            type="button"
            onClick={() => {
              if (!isAuthenticated) {
                onRequireLogin();
                return;
              }
              fileInputRef.current?.click();
            }}
            className="inline-flex items-center gap-2 rounded-lg border border-[var(--bd)] bg-[var(--sf)] px-3.5 py-2 text-sm font-medium text-[var(--ink)] hover:border-[var(--ac)] transition whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Upload className="h-4 w-4 text-[var(--ac)]" />
            Upload files or photos
          </button>

          {speechSupported && (
            <button
              type="button"
              onClick={toggleDictation}
              className={`inline-flex items-center gap-2 rounded-lg border px-3.5 py-2 text-sm font-medium transition whitespace-nowrap shrink-0 cursor-pointer ${
                dictating
                  ? 'border-[var(--bad)] bg-[var(--bad)]/10 text-[var(--bad)]'
                  : 'border-[var(--bd)] bg-[var(--sf)] text-[var(--ink)] hover:border-[var(--ac)]'
              }`}
            >
              {dictating ? <Square className="h-3.5 w-3.5" /> : <Mic className="h-4 w-4 text-[var(--ac)]" />}
              {dictating ? 'Stop' : 'Dictate'}
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              const load = () => {
                onLoadSample();
                setImportStatus({ text: 'Loaded 24 sample entries from 2026.', isError: false });
              };
              if (!isAuthenticated) {
                onRequireLogin(load);
                return;
              }
              load();
            }}
            className="inline-flex items-center rounded-lg border border-[var(--ac)]/40 bg-transparent px-3.5 py-2 text-sm font-medium text-[var(--ac)] hover:bg-[var(--acs)]/50 transition whitespace-nowrap shrink-0 cursor-pointer"
          >
            Load sample year
          </button>

          <button
            type="button"
            onClick={() => {
              onClearAll();
              setImportStatus({ text: '', isError: false });
            }}
            className="inline-flex items-center rounded-lg border border-[var(--bd)] bg-transparent px-3.5 py-2 text-sm font-medium text-[var(--mut)] hover:text-[var(--bad)] hover:border-[var(--bad)]/50 transition whitespace-nowrap shrink-0 cursor-pointer ml-auto"
          >
            Clear all
          </button>
        </div>

        {importStatus.text && (
          <p
            role="status"
            className={`mt-2.5 text-xs font-medium ${
              importStatus.isError ? 'text-[var(--bad)]' : 'text-[var(--mut)]'
            }`}
          >
            {importStatus.text}
          </p>
        )}
      </section>

      <section className="surface-card p-6">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-xl font-bold text-[var(--ink)]">Entries and privacy</h2>
          <p className="text-xs text-[var(--mut)] tabular-nums">
            {entries.length
              ? `${entries.length} ${entries.length === 1 ? 'entry' : 'entries'} · ${privateCount} private`
              : 'No entries yet'}
          </p>
        </div>

        <p className="mt-1 text-sm text-[var(--mut)]">
          Private entries inform your analysis and chat, but are stripped in code before the
          shareable story is written.
        </p>

        <div className="mt-4 flex flex-wrap items-center gap-2.5">
          <input
            type="text"
            value={keyword}
            onChange={(e) => setKeyword(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') handleKeywordPrivacy();
            }}
            placeholder="Keyword, e.g. therapy"
            aria-label="Privacy keyword"
            className="w-full max-w-[240px] rounded-lg border border-[var(--bd)] bg-[var(--bg)] px-3 py-2 text-sm text-[var(--ink)] placeholder:text-[var(--mut)]/70 focus:outline-none focus:ring-2 focus:ring-[var(--ac)]"
          />
          <button
            type="button"
            onClick={handleKeywordPrivacy}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--bd)] bg-[var(--sf)] px-3.5 py-2 text-sm font-medium text-[var(--ink)] hover:border-[var(--ac)] transition whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Lock className="h-3.5 w-3.5 text-[var(--ac)]" />
            Mark matching as private
          </button>
        </div>

        <div className="mt-4 max-h-[380px] overflow-y-auto border-t border-[var(--bd)] divide-y divide-[var(--bd)]">
          {!entries.length ? (
            <div className="py-10 text-center">
              <p className="text-sm text-[var(--mut)]">
                No entries yet. Paste your notes above or load the sample year to try it out.
              </p>
            </div>
          ) : (
            entries.map((entry) => (
              <div
                key={entry.id}
                className={`grid grid-cols-[48px_1fr_auto] sm:grid-cols-[52px_96px_1fr_auto] items-start gap-3 px-2 py-2.5 text-sm transition-colors hover:bg-[var(--acs)]/35 ${
                  entry.priv ? 'entry-private' : ''
                }`}
              >
                <span className="font-mono-num font-semibold text-[var(--ac)]">{entry.id}</span>
                <span className="hidden sm:inline font-mono-num text-xs text-[var(--mut)] pt-0.5">
                  {entry.date || 'undated'}
                </span>
                <span className="text-[var(--ink)] leading-snug break-words">{entry.text}</span>
                <div className="flex items-center gap-3 shrink-0">
                  <label className="inline-flex items-center gap-1.5 text-xs text-[var(--mut)] cursor-pointer select-none whitespace-nowrap">
                    <input
                      type="checkbox"
                      checked={entry.priv}
                      onChange={(e) => onTogglePrivate(entry.id, e.target.checked)}
                      className="h-3.5 w-3.5 accent-[var(--ac)]"
                    />
                    Private
                  </label>
                  <button
                    type="button"
                    onClick={() => onDeleteEntry(entry.id)}
                    aria-label={`Delete entry ${entry.id}`}
                    className="text-[var(--mut)] hover:text-[var(--bad)] transition cursor-pointer p-1"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>

        <div className="mt-5 flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={onAnalyze}
            disabled={analyzing || entries.length === 0}
            className="inline-flex items-center justify-center rounded-lg bg-[var(--ac)] px-5 py-2.5 text-sm font-semibold text-[var(--bg)] hover:brightness-110 active:translate-y-px transition disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap shrink-0 cursor-pointer"
          >
            {analyzing ? 'Analyzing your year…' : 'Analyze my year'}
          </button>

          {analyzeStatus.text && (
            <span
              role="status"
              className={`text-sm ${
                analyzeStatus.isError ? 'text-[var(--bad)] font-medium' : 'text-[var(--mut)]'
              }`}
            >
              {analyzeStatus.text}
            </span>
          )}
        </div>
      </section>
    </div>
  );
}
