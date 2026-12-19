import type { SeasonKey } from '../types';

export interface SeasonPalette {
  ac: string;
  acs: string;
  hl: string;
  tint: string;
  blobs: [string, string, string];
  three: [string, string, string];
}

export interface SeasonDefinition {
  key: SeasonKey;
  label: string;
  particles?: string[];
  light: SeasonPalette;
  dark: SeasonPalette;
}

export const SEASON_ORDER: SeasonKey[] = ['spring', 'summer', 'autumn', 'winter'];

export const SEASONS: Record<SeasonKey, SeasonDefinition> = {
  spring: {
    key: 'spring',
    label: 'Spring',
    particles: ['#ffb3d1', '#ff8fb8', '#ffd6e7', '#f7c6dc'],
    light: {
      ac: '#1f7a4d',
      acs: '#d9f2e3',
      hl: '#f7c6dc',
      tint: '#f0fbf2',
      blobs: ['#ffb3d1', '#a8e6a1', '#fff1a8'],
      three: ['#ff8fb8', '#5fbf78', '#f0c93a'],
    },
    dark: {
      ac: '#7fe0a8',
      acs: '#1f3d2c',
      hl: '#7a3b57',
      tint: '#0f1c14',
      blobs: ['#c2578a', '#3c9a5b', '#8a7a1f'],
      three: ['#ff8fb8', '#5fbf78', '#f0c93a'],
    },
  },
  summer: {
    key: 'summer',
    label: 'Summer',
    particles: ['#ffd23f', '#ffb627', '#fff3a0', '#ffe27a'],
    light: {
      ac: '#b84e08',
      acs: '#fde6c8',
      hl: '#ffd23f',
      tint: '#fff8e8',
      blobs: ['#ffb627', '#35c6e8', '#ff6b6b'],
      three: ['#ffb627', '#35c6e8', '#ff6b6b'],
    },
    dark: {
      ac: '#ffb15c',
      acs: '#4a2f12',
      hl: '#7a5d00',
      tint: '#1c1508',
      blobs: ['#c98a14', '#1f8aa8', '#b34444'],
      three: ['#ffb627', '#35c6e8', '#ff6b6b'],
    },
  },
  autumn: {
    key: 'autumn',
    label: 'Autumn',
    particles: ['#d9622b', '#b8860b', '#8c2f1b', '#e8a33d'],
    light: {
      ac: '#a3400f',
      acs: '#f6dcc9',
      hl: '#e8b04a',
      tint: '#fbf0e6',
      blobs: ['#d9622b', '#b8860b', '#8c2f1b'],
      three: ['#d9622b', '#e8a33d', '#8c2f1b'],
    },
    dark: {
      ac: '#f0985c',
      acs: '#43241a',
      hl: '#6b4a12',
      tint: '#1a110c',
      blobs: ['#a8481e', '#8a650a', '#6e2415'],
      three: ['#d9622b', '#e8a33d', '#8c2f1b'],
    },
  },
  winter: {
    key: 'winter',
    label: 'Winter',
    light: {
      ac: '#1d5fa8',
      acs: '#dcebfa',
      hl: '#bfe3ff',
      tint: '#eef6fd',
      blobs: ['#8ec5ff', '#c9d7ff', '#a6f0f5'],
      three: ['#4f9be8', '#8fb4ff', '#4cc9d6'],
    },
    dark: {
      ac: '#8cc4ff',
      acs: '#1b3350',
      hl: '#2d5b85',
      tint: '#0b141d',
      blobs: ['#2f6fb0', '#4a5fa8', '#2a8a96'],
      three: ['#4f9be8', '#8fb4ff', '#4cc9d6'],
    },
  },
};

export const MONTHS = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
] as const;

export function applySeasonCssVars(season: SeasonKey, isDark: boolean): void {
  const def = SEASONS[season];
  const palette = isDark ? def.dark : def.light;
  const root = document.documentElement;
  root.dataset.season = season;
  root.style.setProperty('--ac', palette.ac);
  root.style.setProperty('--acs', palette.acs);
  root.style.setProperty('--hl', palette.hl);
  root.style.setProperty('--tint', palette.tint);
  palette.blobs.forEach((c, idx) => root.style.setProperty(`--sb${idx + 1}`, c));
  palette.three.forEach((c, idx) => root.style.setProperty(`--t${idx + 1}`, c));
}

export function launchConfetti(): void {
  if (typeof window === 'undefined') return;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const colors = ['#6d7cff', '#f3b95f', '#3fc2a5', '#ef6f6c'];
  for (let i = 0; i < 64; i++) {
    const piece = document.createElement('i');
    piece.style.cssText = `position:fixed;left:50%;top:36%;width:8px;height:12px;background:${colors[i % colors.length]};z-index:50;pointer-events:none;border-radius:2px;`;
    document.body.appendChild(piece);
    const angle = Math.random() * Math.PI * 2;
    const velocity = 190 + Math.random() * 340;
    const anim = piece.animate(
      [
        { transform: 'translate(0, 0) rotate(0deg)', opacity: 1 },
        {
          transform: `translate(${Math.cos(angle) * velocity}px, ${Math.sin(angle) * velocity + 300}px) rotate(${Math.random() * 780}deg)`,
          opacity: 0,
        },
      ],
      {
        duration: 1200 + Math.random() * 800,
        easing: 'cubic-bezier(.1,.7,.3,1)',
      },
    );
    anim.onfinish = () => piece.remove();
  }
}
