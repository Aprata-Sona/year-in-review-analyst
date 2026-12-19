import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Moon,
  Sun,
  LogIn,
  LogOut,
  Flower2,
  SunMedium,
  Leaf,
  Snowflake,
  Palette,
  Sparkles,
  Zap,
  Building2,
} from 'lucide-react';
import type {
  AnalysisResult,
  AnimeStyle,
  ChatMessage,
  EntryItem,
  PlanResult,
  SeasonKey,
  TabId,
  UserSession,
} from './types';
import {
  MONTHS,
  SEASON_ORDER,
  SEASONS,
  applySeasonCssVars,
  launchConfetti,
} from './lib/seasons';
import {
  ANIME_ORDER,
  ANIME_STYLES,
  CELEBRATION_LINES,
  applyAnimeCssVars,
  launchAnimeBurst,
  resolveEffectiveDark,
} from './lib/anime';
import { buildSampleEntries, ingestContent } from './lib/parsers';
import {
  analyzeYear,
  askAnalyst,
  buildYearPlan,
  challengeInsight,
  generateShareStory,
} from './lib/api';
import {
  clearStoredSession,
  loadStoredSession,
  loadWorkspace,
  saveWorkspace,
} from './lib/auth';
import { AmbientBackdrop } from './components/AmbientBackdrop';
import { LoginModal } from './components/LoginModal';
import { EvidencePopover } from './components/EvidencePopover';
import { KirokuMascot } from './components/KirokuMascot';
import { DataTab } from './components/DataTab';
import { InsightsTab } from './components/InsightsTab';
import { ChatTab } from './components/ChatTab';
import { PlanTab } from './components/PlanTab';
import { StoryTab } from './components/StoryTab';

const TABS: Array<{ id: TabId; label: string }> = [
  { id: 'data', label: 'Data' },
  { id: 'insights', label: 'Insights' },
  { id: 'chat', label: 'Chat' },
  { id: 'plan', label: 'Plan' },
  { id: 'story', label: 'Story' },
];

const SEASON_ICONS: Record<SeasonKey, typeof Flower2> = {
  spring: Flower2,
  summer: SunMedium,
  autumn: Leaf,
  winter: Snowflake,
};

const ANIME_ICONS: Record<AnimeStyle, typeof Palette> = {
  off: Palette,
  shojo: Sparkles,
  shonen: Zap,
  neon: Building2,
};

const THEME_STORAGE_KEY = 'yr_theme_mode';
const ANIME_STORAGE_KEY = 'anime_style';

function getInitialDark(): boolean {
  try {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === 'dark') return true;
    if (saved === 'light') return false;
  } catch {
    // Ignore storage errors
  }
  return typeof window !== 'undefined' &&
    window.matchMedia('(prefers-color-scheme: dark)').matches;
}

function getInitialAnime(): AnimeStyle {
  try {
    const saved = localStorage.getItem(ANIME_STORAGE_KEY) as AnimeStyle | null;
    if (saved && ANIME_ORDER.includes(saved)) return saved;
  } catch {
    // Ignore storage errors
  }
  return 'shojo';
}

export default function App() {
  const [session, setSession] = useState<UserSession | null>(() => loadStoredSession());
  const [isDark, setIsDark] = useState<boolean>(getInitialDark);
  const [animeStyle, setAnimeStyle] = useState<AnimeStyle>(getInitialAnime);
  const [season, setSeason] = useState<SeasonKey>('spring');
  const [activeTab, setActiveTab] = useState<TabId>('data');

  const [entries, setEntries] = useState<EntryItem[]>([]);
  const [nextId, setNextId] = useState<number>(0);
  const [insights, setInsights] = useState<AnalysisResult | null>(null);
  const [chat, setChat] = useState<ChatMessage[]>([]);
  const [plan, setPlan] = useState<PlanResult | null>(null);
  const [story, setStory] = useState<string>('');
  const [storyUsedCount, setStoryUsedCount] = useState<number | null>(null);

  const [analyzing, setAnalyzing] = useState(false);
  const [analyzeStatus, setAnalyzeStatus] = useState({ text: '', isError: false });
  const [chatLoading, setChatLoading] = useState(false);
  const [planLoading, setPlanLoading] = useState(false);
  const [planStatus, setPlanStatus] = useState({ text: '', isError: false });
  const [storyLoading, setStoryLoading] = useState(false);
  const [storyStatus, setStoryStatus] = useState({ text: '', isError: false });
  const [selectedEvidenceId, setSelectedEvidenceId] = useState<string | null>(null);
  const [showLogin, setShowLogin] = useState(false);
  const [mascotMessage, setMascotMessage] = useState<string | null>(null);

  const boostRef = useRef<number>(0);
  const sceneRef = useRef<HTMLDivElement | null>(null);
  const cycleTimerRef = useRef<number | null>(null);
  const pendingActionRef = useRef<(() => void) | null>(null);
  const bubbleTimerRef = useRef<number | null>(null);

  const effectiveDark = resolveEffectiveDark(animeStyle, isDark);

  const sayMascot = useCallback((text: string, durationMs = 4200) => {
    setMascotMessage(text);
    if (bubbleTimerRef.current !== null) {
      window.clearTimeout(bubbleTimerRef.current);
    }
    bubbleTimerRef.current = window.setTimeout(() => {
      setMascotMessage(null);
    }, durationMs);
  }, []);

  const celebrate = useCallback(() => {
    launchConfetti();
    launchAnimeBurst(animeStyle);
    if (animeStyle !== 'off') {
      sayMascot(CELEBRATION_LINES[Math.floor(Math.random() * CELEBRATION_LINES.length)]);
    }
  }, [animeStyle, sayMascot]);

  useEffect(() => {
    return () => {
      if (bubbleTimerRef.current !== null) {
        window.clearTimeout(bubbleTimerRef.current);
      }
    };
  }, []);

  // Sync anime style, effective dark mode class, and season palette
  useEffect(() => {
    const root = document.documentElement;
    applyAnimeCssVars(animeStyle);
    root.classList.toggle('dark', effectiveDark);
    try {
      localStorage.setItem(THEME_STORAGE_KEY, isDark ? 'dark' : 'light');
      localStorage.setItem(ANIME_STORAGE_KEY, animeStyle);
    } catch {
      // Ignore storage errors
    }
    applySeasonCssVars(season, effectiveDark);
  }, [animeStyle, effectiveDark, isDark, season]);

  // Shōjo pointer sparkle & heart trail
  useEffect(() => {
    if (animeStyle !== 'shojo') return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    const handleTrail = (e: PointerEvent) => {
      if (e.pointerType === 'touch' || Math.random() > 0.3) return;
      const glyphs = ['✦', '✧', '♥'];
      const el = document.createElement('i');
      el.textContent = glyphs[Math.floor(Math.random() * glyphs.length)];
      el.style.cssText = `position:fixed;left:${e.clientX}px;top:${e.clientY}px;z-index:45;pointer-events:none;color:var(--ac);font-style:normal;font-size:${10 + Math.random() * 12}px;`;
      document.body.appendChild(el);
      const anim = el.animate(
        [
          { transform: 'translate(0,0) scale(1)', opacity: 1 },
          {
            transform: `translate(${(Math.random() - 0.5) * 40}px,${20 + Math.random() * 28}px) scale(0.2) rotate(180deg)`,
            opacity: 0,
          },
        ],
        { duration: 780 },
      );
      anim.onfinish = () => el.remove();
    };

    window.addEventListener('pointermove', handleTrail, { passive: true });
    return () => window.removeEventListener('pointermove', handleTrail);
  }, [animeStyle]);

  // Automatic 5s season cycle (pauses under reduced motion)
  const startSeasonCycle = useCallback((fromSeason: SeasonKey) => {
    if (cycleTimerRef.current !== null) {
      window.clearInterval(cycleTimerRef.current);
      cycleTimerRef.current = null;
    }
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let idx = SEASON_ORDER.indexOf(fromSeason);
    cycleTimerRef.current = window.setInterval(() => {
      idx = (idx + 1) % SEASON_ORDER.length;
      setSeason(SEASON_ORDER[idx]);
      boostRef.current = 1.4;
    }, 5000);
  }, []);

  useEffect(() => {
    startSeasonCycle('spring');
    return () => {
      if (cycleTimerRef.current !== null) {
        window.clearInterval(cycleTimerRef.current);
      }
    };
  }, [startSeasonCycle]);

  // Load workspace when session becomes active
  useEffect(() => {
    if (!session) return;
    const saved = loadWorkspace(session);
    if (saved) {
      setEntries(Array.isArray(saved.entries) ? saved.entries : []);
      setNextId(typeof saved.nextId === 'number' ? saved.nextId : 0);
      setInsights(saved.insights || null);
      setChat(Array.isArray(saved.chat) ? saved.chat : []);
      setPlan(saved.plan || null);
      setStory(typeof saved.story === 'string' ? saved.story : '');
      setStoryUsedCount(typeof saved.storyUsedCount === 'number' ? saved.storyUsedCount : null);
    }
  }, [session]);

  // Persist workspace changes
  useEffect(() => {
    if (!session) return;
    saveWorkspace(session, {
      entries,
      nextId,
      insights,
      chat,
      plan,
      story,
      storyUsedCount,
    });
  }, [session, entries, nextId, insights, chat, plan, story, storyUsedCount]);

  // Subtle parallax on 3D month ring
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const handleMove = (e: PointerEvent) => {
      if (e.pointerType === 'touch' || !sceneRef.current) return;
      const ry = (e.clientX / window.innerWidth - 0.5) * 22;
      const rx = (e.clientY / window.innerHeight - 0.5) * -14;
      sceneRef.current.style.transform = `rotateY(${ry}deg) rotateX(${rx}deg)`;
    };
    window.addEventListener('pointermove', handleMove, { passive: true });
    return () => window.removeEventListener('pointermove', handleMove);
  }, []);

  const handleSelectSeason = (nextSeason: SeasonKey) => {
    setSeason(nextSeason);
    boostRef.current = 1.8;
    startSeasonCycle(nextSeason);
  };

  const handleSwitchTab = (tab: TabId) => {
    setActiveTab(tab);
    boostRef.current = 1;
  };

  const handleRequireLogin = useCallback((afterLogin?: () => void) => {
    pendingActionRef.current = afterLogin || null;
    setShowLogin(true);
  }, []);

  const handleSelectAnime = (nextStyle: AnimeStyle) => {
    setAnimeStyle(nextStyle);
    boostRef.current = 2.4;
    if (nextStyle === 'off') {
      setMascotMessage(null);
    } else {
      const msg = ANIME_STYLES[nextStyle].switchMessage;
      if (msg) sayMascot(msg);
    }
  };

  const handleToggleDarkMode = () => {
    const nextDark = !effectiveDark;
    setIsDark(nextDark);
    if (animeStyle !== 'off') {
      setAnimeStyle('off');
      setMascotMessage(null);
    }
  };

  const handleEnterSession = (nextSession: UserSession) => {
    setSession(nextSession);
    setShowLogin(false);
    boostRef.current = 2;
    celebrate();
    const pending = pendingActionRef.current;
    pendingActionRef.current = null;
    if (pending) {
      window.setTimeout(pending, 80);
    }
  };

  const handleLogout = () => {
    clearStoredSession();
    setSession(null);
    setEntries([]);
    setNextId(0);
    setInsights(null);
    setChat([]);
    setPlan(null);
    setStory('');
    setStoryUsedCount(null);
    setAnalyzeStatus({ text: '', isError: false });
    setPlanStatus({ text: '', isError: false });
    setStoryStatus({ text: '', isError: false });
    setSelectedEvidenceId(null);
    setActiveTab('data');
  };

  const handleAddPasted = (text: string) => {
    const result = ingestContent('pasted.txt', text, nextId);
    if (result.entries.length > 0) {
      setEntries((prev) => [...prev, ...result.entries]);
      setNextId(result.nextId);
    }
  };

  const handleIngestFile = (fileName: string, content: string): number => {
    const result = ingestContent(fileName, content, nextId);
    if (result.entries.length > 0) {
      setEntries((prev) => [...prev, ...result.entries]);
      setNextId(result.nextId);
    }
    return result.entries.length;
  };

  const handleLoadSample = () => {
    const sample = buildSampleEntries();
    setEntries(sample.entries);
    setNextId(sample.nextId);
    setAnalyzeStatus({ text: '', isError: false });
  };

  const handleClearAll = () => {
    setEntries([]);
    setNextId(0);
    setInsights(null);
    setChat([]);
    setPlan(null);
    setStory('');
    setStoryUsedCount(null);
    setAnalyzeStatus({ text: '', isError: false });
    setPlanStatus({ text: '', isError: false });
    setStoryStatus({ text: '', isError: false });
    setSelectedEvidenceId(null);
  };

  const handleTogglePrivate = (id: string, priv: boolean) => {
    setEntries((prev) => prev.map((e) => (e.id === id ? { ...e, priv } : e)));
  };

  const handleDeleteEntry = (id: string) => {
    setEntries((prev) => prev.filter((e) => e.id !== id));
    if (selectedEvidenceId === id) {
      setSelectedEvidenceId(null);
    }
  };

  const handleMarkKeywordPrivate = (keyword: string): number => {
    const needle = keyword.toLowerCase();
    let count = 0;
    setEntries((prev) =>
      prev.map((entry) => {
        if (entry.text.toLowerCase().includes(needle) && !entry.priv) {
          count += 1;
          return { ...entry, priv: true };
        }
        return entry;
      }),
    );
    return count;
  };

  const handleAnalyze = async () => {
    if (!session) {
      handleRequireLogin();
      return;
    }
    if (!entries.length) {
      setAnalyzeStatus({ text: 'Add some data first.', isError: true });
      return;
    }
    setAnalyzing(true);
    setAnalyzeStatus({ text: 'Analyzing… this can take up to a minute.', isError: false });
    try {
      const result = await analyzeYear(entries);
      setInsights(result);
      setAnalyzeStatus({ text: 'Done. See Insights.', isError: false });
      setActiveTab('insights');
      boostRef.current = 2.4;
      celebrate();
    } catch (err) {
      setAnalyzeStatus({
        text: err instanceof Error ? err.message : 'Could not analyze your year.',
        isError: true,
      });
    } finally {
      setAnalyzing(false);
    }
  };

  const handleChallengeInsight = async (index: number, argument: string) => {
    if (!insights) return;
    const target = insights.items[index];
    if (!target) return;
    const response = await challengeInsight(target, argument, entries);
    const previousText = `${target.title}: ${target.explanation}`;
    const updatedItems = insights.items.map((item, idx) =>
      idx === index
        ? {
            ...item,
            title: response.title,
            explanation: response.explanation,
            evidence: response.evidence?.length ? response.evidence : item.evidence,
            confidence: response.confidence || item.confidence,
            reasoning: `${response.verdict === 'held' ? 'Position held. ' : 'Updated. '}${response.reasoning}`,
            rev: response.verdict === 'revised' || Boolean(item.rev),
            history: [...(item.history || []), previousText],
          }
        : item,
    );
    setInsights({ ...insights, items: updatedItems });
  };

  const handleAskChat = async (question: string) => {
    if (!session) {
      handleRequireLogin();
      return;
    }
    if (!entries.length) {
      setChat((prev) => [
        ...prev,
        {
          id: `m-${Date.now()}`,
          role: 'assistant',
          text: 'Add data on the Data tab so I have something to read.',
        },
      ]);
      return;
    }
    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      text: question,
    };
    const nextHistory = [...chat, userMsg];
    setChat(nextHistory);
    setChatLoading(true);
    try {
      const result = await askAnalyst(
        question,
        entries,
        nextHistory,
        insights?.items || [],
      );
      setChat((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          text: result.answer,
          evidence: result.evidence,
          evidenceStrength: result.evidence_strength,
        },
      ]);
    } catch (err) {
      setChat((prev) => [
        ...prev,
        {
          id: `e-${Date.now()}`,
          role: 'assistant',
          text: err instanceof Error ? err.message : 'Something went wrong.',
          isError: true,
        },
      ]);
    } finally {
      setChatLoading(false);
    }
  };

  const handleBuildPlan = async (adjustment: string) => {
    if (!session) {
      handleRequireLogin();
      return;
    }
    if (!entries.length) {
      setPlanStatus({ text: 'Add data first.', isError: true });
      return;
    }
    setPlanLoading(true);
    setPlanStatus({ text: 'Planning…', isError: false });
    try {
      const result = await buildYearPlan(entries, insights?.items || [], adjustment);
      setPlan(result);
      setPlanStatus({ text: 'Plan updated.', isError: false });
    } catch (err) {
      setPlanStatus({
        text: err instanceof Error ? err.message : 'Could not build your plan.',
        isError: true,
      });
    } finally {
      setPlanLoading(false);
    }
  };

  const handleWriteStory = async () => {
    if (!session) {
      handleRequireLogin();
      return;
    }
    if (!entries.length) {
      setStoryStatus({ text: 'Add data first.', isError: true });
      return;
    }
    const openEntries = entries.filter((e) => !e.priv);
    if (!openEntries.length) {
      setStoryStatus({
        text: 'Every entry is private, so there is nothing to share.',
        isError: true,
      });
      return;
    }
    setStoryLoading(true);
    setStoryStatus({ text: 'Writing…', isError: false });
    try {
      const result = await generateShareStory(entries);
      setStory(result.story);
      setStoryUsedCount(result.usedCount);
      setStoryStatus({
        text: `Written from ${result.usedCount} shared entries; ${entries.length - result.usedCount} private entries were left out.`,
        isError: false,
      });
      boostRef.current = 2.4;
      celebrate();
    } catch (err) {
      setStoryStatus({
        text: err instanceof Error ? err.message : 'Could not write your story.',
        isError: true,
      });
    } finally {
      setStoryLoading(false);
    }
  };

  const selectedEntry = selectedEvidenceId
    ? entries.find((e) => e.id === selectedEvidenceId.trim()) || null
    : null;
  const privateCount = entries.filter((e) => e.priv).length;

  return (
    <div className="min-h-screen relative">
      <AmbientBackdrop season={season} isDark={effectiveDark} boostRef={boostRef} />

      {showLogin && !session && (
        <LoginModal
          onEnter={handleEnterSession}
          onClose={() => {
            pendingActionRef.current = null;
            setShowLogin(false);
          }}
        />
      )}

      <div>
        {/* Clean Top Utility Bar */}
        <header className="no-print mx-auto max-w-[1060px] px-5 pt-5 pb-2">
          <div className="flex items-center justify-between gap-4 border-b border-[var(--bd)]/70 pb-3.5">
            <span className="font-display text-lg font-extrabold tracking-tight text-[var(--ink)] whitespace-nowrap shrink-0">
              Year-in-Review Analyst
            </span>

            <div className="flex items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={handleToggleDarkMode}
                aria-label={effectiveDark ? 'Switch to light mode' : 'Switch to dark mode'}
                className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[var(--bd)] bg-[var(--sf)] text-[var(--ink)] hover:border-[var(--ac)] transition cursor-pointer"
              >
                {effectiveDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
              </button>

              {session ? (
                <div className="flex items-center gap-2.5 pl-1">
                  <span className="hidden sm:inline text-sm font-medium text-[var(--mut)] whitespace-nowrap">
                    Hi, <span className="text-[var(--ink)]">{session.name}</span>
                  </span>
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--bd)] bg-[var(--sf)] px-3 py-1.5 text-xs font-medium text-[var(--ink)] hover:border-[var(--ac)] transition whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    Log out
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => handleRequireLogin()}
                  aria-label="Log in"
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[var(--ac)] px-3.5 text-xs font-semibold text-[var(--bg)] hover:brightness-110 transition whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <LogIn className="h-3.5 w-3.5" />
                  Log in
                </button>
              )}
            </div>
          </div>

          {/* Hero Section with Season Controls & 3D Month Ring */}
          <div className="mt-7 flex flex-col md:flex-row md:items-center md:justify-between gap-8">
            <div className="max-w-xl">
              <h1 className="hero-title text-[clamp(2.25rem,5vw,3.4rem)] font-extrabold tracking-tight">
                See your year clearly.
              </h1>
              <p className="mt-3 text-base text-[var(--mut)] max-w-[54ch] leading-relaxed">
                Bring your messy notes, calendars, and logs. Get honest patterns with proof, push
                back when something feels off, plan next year, and share a story that skips
                anything private.
              </p>

              <div
                role="group"
                aria-label="Season theme"
                className="mt-5 flex flex-wrap items-center gap-2"
              >
                {SEASON_ORDER.map((key) => {
                  const Icon = SEASON_ICONS[key];
                  const active = season === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => handleSelectSeason(key)}
                      aria-pressed={active}
                      className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium border transition whitespace-nowrap shrink-0 cursor-pointer ${
                        active
                          ? 'bg-[var(--ac)] text-[var(--bg)] border-[var(--ac)] shadow-sm'
                          : 'bg-[var(--sf)] text-[var(--ink)] border-[var(--bd)] hover:border-[var(--ac)]'
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" />
                      {SEASONS[key].label}
                    </button>
                  );
                })}
              </div>

              <div
                role="group"
                aria-label="Anime style"
                className="mt-2.5 flex flex-wrap items-center gap-2"
              >
                {ANIME_ORDER.map((key) => {
                  const Icon = ANIME_ICONS[key];
                  const active = animeStyle === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => handleSelectAnime(key)}
                      aria-pressed={active}
                      className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium border transition whitespace-nowrap shrink-0 cursor-pointer ${
                        active
                          ? 'bg-[var(--ac)] text-[var(--bg)] border-[var(--ac)] shadow-sm'
                          : 'bg-[var(--sf)] text-[var(--ink)] border-[var(--bd)] hover:border-[var(--ac)]'
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" />
                      {ANIME_STYLES[key].label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="hidden sm:flex justify-center md:justify-end shrink-0" aria-hidden="true">
              <div ref={sceneRef} className="month-scene">
                <div className="month-ring">
                  {MONTHS.map((month, idx) => (
                    <b
                      key={month}
                      className={`month-tile month-tile-${idx % 3}`}
                      style={{
                        transform: `rotateY(${idx * 30}deg) translateZ(114px)`,
                      }}
                    >
                      {month}
                    </b>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </header>

        {/* Primary Tab Bar */}
        <nav
          role="tablist"
          aria-label="Workspace sections"
          className="no-print sticky top-0 z-20 mx-auto max-w-[1060px] px-5 pt-4 pb-3"
        >
          <div className="flex gap-1.5 overflow-x-auto rounded-xl border border-[var(--bd)] bg-[var(--sf)]/95 p-1.5 shadow-sm">
            {TABS.map((tab) => {
              const selected = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  role="tab"
                  type="button"
                  aria-selected={selected}
                  onClick={() => handleSwitchTab(tab.id)}
                  className={`flex-1 min-w-[84px] rounded-lg px-3.5 py-2 text-sm font-medium transition whitespace-nowrap shrink-0 cursor-pointer ${
                    selected
                      ? 'bg-[var(--ac)] text-[var(--bg)] shadow-sm'
                      : 'text-[var(--mut)] hover:text-[var(--ink)] hover:bg-[var(--acs)]/45'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </nav>

        {/* Main Workspace Content */}
        <main className="mx-auto max-w-[1060px] px-5 pt-2 pb-24">
          {activeTab === 'data' && (
            <DataTab
              entries={entries}
              isAuthenticated={Boolean(session)}
              onRequireLogin={handleRequireLogin}
              analyzing={analyzing}
              analyzeStatus={analyzeStatus}
              onAddPasted={handleAddPasted}
              onIngestFile={handleIngestFile}
              onLoadSample={handleLoadSample}
              onClearAll={handleClearAll}
              onTogglePrivate={handleTogglePrivate}
              onDeleteEntry={handleDeleteEntry}
              onMarkKeywordPrivate={handleMarkKeywordPrivate}
              onAnalyze={handleAnalyze}
            />
          )}

          {activeTab === 'insights' && (
            <InsightsTab
              insights={insights}
              analyzing={analyzing}
              hasEntries={entries.length > 0}
              onSelectEvidence={(id) => setSelectedEvidenceId(id)}
              onChallengeInsight={handleChallengeInsight}
              onGoToData={() => handleSwitchTab('data')}
            />
          )}

          {activeTab === 'chat' && (
            <ChatTab
              messages={chat}
              loading={chatLoading}
              hasEntries={entries.length > 0}
              onAsk={handleAskChat}
              onSelectEvidence={(id) => setSelectedEvidenceId(id)}
            />
          )}

          {activeTab === 'plan' && (
            <PlanTab
              plan={plan}
              loading={planLoading}
              status={planStatus}
              hasEntries={entries.length > 0}
              onBuildPlan={handleBuildPlan}
              onSelectEvidence={(id) => setSelectedEvidenceId(id)}
            />
          )}

          {activeTab === 'story' && (
            <StoryTab
              totalEntries={entries.length}
              privateEntries={privateCount}
              story={story}
              loading={storyLoading}
              status={storyStatus}
              onWriteStory={handleWriteStory}
            />
          )}
        </main>
      </div>

      <KirokuMascot
        visible={animeStyle !== 'off'}
        message={mascotMessage}
        paused={showLogin && !session}
        onSay={sayMascot}
      />

      <EvidencePopover
        evidenceId={selectedEvidenceId}
        entry={selectedEntry}
        onClose={() => setSelectedEvidenceId(null)}
      />
    </div>
  );
}
