import type { AnimeStyle } from '../types';

export interface AnimeDefinition {
  key: AnimeStyle;
  label: string;
  switchMessage?: string;
  vars?: Record<string, string>;
}

export const ANIME_ORDER: AnimeStyle[] = ['off', 'shojo', 'shonen', 'neon'];

export const ANIME_STYLES: Record<AnimeStyle, AnimeDefinition> = {
  off: {
    key: 'off',
    label: 'Off',
  },
  shojo: {
    key: 'shojo',
    label: 'Shōjo',
    switchMessage: 'Kyaa~! Sparkle mode on!',
    vars: {
      '--bg': '#fff3f8',
      '--sf': '#ffffff',
      '--ink': '#4a2a45',
      '--mut': '#8a6482',
      '--bd': '#f2c6dc',
    },
  },
  shonen: {
    key: 'shonen',
    label: 'Shōnen',
    switchMessage: "Let's go all out!",
    vars: {
      '--bg': '#f6f1e3',
      '--sf': '#ffffff',
      '--ink': '#111111',
      '--mut': '#4b4b4b',
      '--bd': '#111111',
    },
  },
  neon: {
    key: 'neon',
    label: 'Neo-Tokyo',
    switchMessage: 'Welcome to Neo-Tokyo.',
    vars: {
      '--bg': '#0a0820',
      '--sf': '#15103a',
      '--ink': '#eaf6ff',
      '--mut': '#9aa8d6',
      '--bd': '#3a2f8a',
    },
  },
};

export const KIROKU_TIPS = [
  'Tap an evidence chip to see the proof behind an insight.',
  'Mark private entries before writing your story.',
  'Ask me which month drained you most!',
  'Disagree with an insight? Use Challenge this.',
  'Photos of handwritten notes work too.',
];

export const CELEBRATION_LINES = [
  'Yatta! All done!',
  'Sugoi! Take a look!',
  'Kira-kira! Nice work!',
];

export function resolveEffectiveDark(anime: AnimeStyle, manualDark: boolean): boolean {
  if (anime === 'neon') return true;
  if (anime === 'shojo' || anime === 'shonen') return false;
  return manualDark;
}

export function applyAnimeCssVars(anime: AnimeStyle): void {
  const root = document.documentElement;
  ['--bg', '--sf', '--ink', '--mut', '--bd'].forEach((v) => root.style.removeProperty(v));
  if (anime === 'off') {
    delete root.dataset.anime;
    return;
  }
  root.dataset.anime = anime;
  const vars = ANIME_STYLES[anime].vars;
  if (vars) {
    Object.entries(vars).forEach(([k, val]) => root.style.setProperty(k, val));
  }
}

export function launchAnimeBurst(anime: AnimeStyle): void {
  if (typeof window === 'undefined' || anime === 'off') return;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  const text =
    anime === 'shojo' ? 'KIRA KIRA ✦' : anime === 'shonen' ? 'SUGOI!!' : 'SYSTEM ONLINE';
  const font =
    anime === 'neon'
      ? "'Orbitron', sans-serif"
      : anime === 'shonen'
        ? "'Dela Gothic One', sans-serif"
        : "'Mochiy Pop One', sans-serif";
  const color = anime === 'shonen' ? '#ffe14d' : '#ffffff';
  const stroke =
    anime === 'shonen' ? '3px #111111' : anime === 'shojo' ? '2px var(--ac)' : '0';
  const shadow =
    anime === 'shonen'
      ? '6px 6px 0 #111111'
      : '0 0 24px var(--ac), 0 0 6px var(--ac)';

  const el = document.createElement('div');
  el.textContent = text;
  el.style.cssText = `position:fixed;left:50%;top:42%;z-index:60;pointer-events:none;white-space:nowrap;line-height:1;font-size:clamp(2rem,9vw,5.4rem);font-family:${font};color:${color};-webkit-text-stroke:${stroke};text-shadow:${shadow};`;
  document.body.appendChild(el);

  const anim = el.animate(
    [
      { transform: 'translate(-50%,-50%) scale(0.2) rotate(-14deg)', opacity: 0 },
      { transform: 'translate(-50%,-50%) scale(1.14) rotate(-6deg)', opacity: 1, offset: 0.25 },
      { transform: 'translate(-50%,-50%) scale(1) rotate(-6deg)', opacity: 1, offset: 0.75 },
      { transform: 'translate(-50%,-62%) scale(1.08) rotate(-6deg)', opacity: 0 },
    ],
    { duration: 1450, easing: 'ease-out' },
  );
  anim.onfinish = () => el.remove();
}
