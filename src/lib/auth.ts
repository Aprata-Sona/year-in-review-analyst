import type { UserSession, WorkspaceSnapshot } from '../types';

const USERS_KEY = 'yr_users_v1';
const SESSION_KEY = 'yr_session_v1';
const WORKSPACE_PREFIX = 'yr_workspace_v1_';

interface StoredUser {
  name: string;
  salt: string;
  hash: string;
}

function getUsers(): Record<string, StoredUser> {
  try {
    return JSON.parse(localStorage.getItem(USERS_KEY) || '{}') as Record<string, StoredUser>;
  } catch {
    return {};
  }
}

function saveUsers(users: Record<string, StoredUser>): void {
  try {
    localStorage.setItem(USERS_KEY, JSON.stringify(users));
  } catch {
    // Storage quota or unavailable
  }
}

async function hashPassword(input: string): Promise<string> {
  if (typeof window !== 'undefined' && window.crypto?.subtle) {
    const buffer = await window.crypto.subtle.digest(
      'SHA-256',
      new TextEncoder().encode(input),
    );
    return Array.from(new Uint8Array(buffer))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  let h = 5381;
  for (const ch of input) {
    h = ((h << 5) + h + ch.charCodeAt(0)) | 0;
  }
  return `x${h}`;
}

function generateSalt(): string {
  const bytes = new Uint8Array(8);
  if (typeof window !== 'undefined' && window.crypto?.getRandomValues) {
    window.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function passwordScore(pw: string): { score: number; label: string } {
  if (!pw) return { score: 0, label: '' };
  let score = 0;
  if (pw.length >= 8) score += 1;
  if (/[A-Z]/.test(pw)) score += 1;
  if (/[0-9]/.test(pw)) score += 1;
  if (/[^A-Za-z0-9]/.test(pw)) score += 1;
  if (pw.length >= 12) score += 1;
  const clamped = Math.max(score, 1);
  const labels = ['', 'Too weak', 'Weak', 'Okay', 'Good', 'Strong'];
  return { score: clamped, label: labels[clamped] };
}

export async function registerLocalAccount(
  name: string,
  email: string,
  password: string,
  remember: boolean,
): Promise<UserSession> {
  const normalizedEmail = email.trim().toLowerCase();
  const trimmedName = name.trim();
  if (!trimmedName) throw new Error('Enter your name.');
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(normalizedEmail)) {
    throw new Error('Enter a valid email address.');
  }
  if (password.length < 8) {
    throw new Error('Use at least 8 characters for your password.');
  }
  const users = getUsers();
  if (users[normalizedEmail]) {
    throw new Error('That email already has an account. Log in instead.');
  }
  const salt = generateSalt();
  const hash = await hashPassword(salt + password);
  users[normalizedEmail] = { name: trimmedName, salt, hash };
  saveUsers(users);
  const session: UserSession = { email: normalizedEmail, name: trimmedName, isGuest: false };
  persistSession(session, remember);
  return session;
}

export async function loginLocalAccount(
  email: string,
  password: string,
  remember: boolean,
): Promise<UserSession> {
  const normalizedEmail = email.trim().toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(normalizedEmail)) {
    throw new Error('Enter a valid email address.');
  }
  if (!password) {
    throw new Error('Enter your password.');
  }
  const users = getUsers();
  const user = users[normalizedEmail];
  if (!user) {
    throw new Error('No account with that email. Create one first.');
  }
  const computed = await hashPassword(user.salt + password);
  if (computed !== user.hash) {
    throw new Error('Wrong password. Try again.');
  }
  const session: UserSession = { email: normalizedEmail, name: user.name, isGuest: false };
  persistSession(session, remember);
  return session;
}

export function persistSession(session: UserSession, remember: boolean): void {
  try {
    localStorage.removeItem(SESSION_KEY);
    sessionStorage.removeItem(SESSION_KEY);
    const target = remember ? localStorage : sessionStorage;
    target.setItem(SESSION_KEY, JSON.stringify(session));
  } catch {
    // Ignore storage errors
  }
}

export function loadStoredSession(): UserSession | null {
  try {
    const raw = localStorage.getItem(SESSION_KEY) || sessionStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as UserSession;
    return parsed?.name ? parsed : null;
  } catch {
    return null;
  }
}

export function clearStoredSession(): void {
  try {
    localStorage.removeItem(SESSION_KEY);
    sessionStorage.removeItem(SESSION_KEY);
  } catch {
    // Ignore storage errors
  }
}

function workspaceKey(session: UserSession | null): string {
  const id = session && !session.isGuest && session.email ? session.email : 'guest';
  return `${WORKSPACE_PREFIX}${id}`;
}

export function loadWorkspace(session: UserSession | null): WorkspaceSnapshot | null {
  try {
    const raw = localStorage.getItem(workspaceKey(session));
    if (!raw) return null;
    return JSON.parse(raw) as WorkspaceSnapshot;
  } catch {
    return null;
  }
}

export function saveWorkspace(session: UserSession | null, snapshot: WorkspaceSnapshot): void {
  try {
    localStorage.setItem(workspaceKey(session), JSON.stringify(snapshot));
  } catch {
    // Ignore quota errors
  }
}
