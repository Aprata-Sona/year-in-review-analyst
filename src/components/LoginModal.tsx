import { useEffect, useState, type FormEvent } from 'react';
import { BookOpen, Eye, EyeOff, X } from 'lucide-react';
import type { UserSession } from '../types';
import { loginLocalAccount, passwordScore, registerLocalAccount } from '../lib/auth';

interface LoginModalProps {
  onEnter: (session: UserSession, isGuest?: boolean) => void;
  onClose?: () => void;
}

export function LoginModal({ onEnter, onClose }: LoginModalProps) {
  const [mode, setMode] = useState<'in' | 'up'>('in');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [remember, setRemember] = useState(true);
  const [showPass, setShowPass] = useState(false);
  const [error, setError] = useState('');
  const [shakeKey, setShakeKey] = useState(0);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!onClose) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const isSignUp = mode === 'up';
  const pwStrength = passwordScore(password);

  const triggerError = (message: string) => {
    setError(message);
    setShakeKey((k) => k + 1);
  };

  const switchMode = (next: 'in' | 'up') => {
    setMode(next);
    setError('');
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const session = isSignUp
        ? await registerLocalAccount(name, email, password, remember)
        : await loginLocalAccount(email, password, remember);
      onEnter(session, false);
    } catch (err) {
      triggerError(err instanceof Error ? err.message : 'Unable to sign in.');
    } finally {
      setSubmitting(false);
    }
  };

  const strengthColor =
    pwStrength.score <= 2
      ? 'var(--bad)'
      : pwStrength.score === 3
        ? 'var(--warn)'
        : 'var(--ok)';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="login-title"
      onClick={(e) => {
        if (onClose && e.target === e.currentTarget) onClose();
      }}
      className="no-print fixed inset-0 z-50 flex items-center justify-center p-5 overflow-y-auto bg-[var(--bg)]/80"
    >
      <div
        key={shakeKey}
        className={`surface-card relative w-full max-w-[420px] p-7 text-center ${error ? 'shake-error' : ''}`}
      >
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Close login dialog"
            className="absolute right-3.5 top-3.5 inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--bd)] text-[var(--mut)] hover:text-[var(--ink)] hover:border-[var(--ac)] transition cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        )}
        <div
          aria-hidden="true"
          className="mx-auto mb-3 grid h-16 w-16 place-items-center rounded-2xl text-white shadow-lg"
          style={{
            background: 'linear-gradient(150deg, var(--ac), color-mix(in srgb, var(--ac) 55%, #000))',
          }}
        >
          <BookOpen className="h-8 w-8" />
        </div>

        <h2 id="login-title" className="text-2xl font-extrabold text-[var(--ink)]">
          {isSignUp ? 'Create your account' : 'Welcome back'}
        </h2>
        <p className="mt-1 text-sm text-[var(--mut)]">
          {isSignUp ? 'Start a private space for your year.' : 'Log in to see your year clearly.'}
        </p>

        <div className="mt-5 grid grid-cols-2 gap-1.5 rounded-lg border border-[var(--bd)] bg-[var(--bg)] p-1">
          <button
            type="button"
            onClick={() => switchMode('in')}
            aria-pressed={!isSignUp}
            className={`rounded-md py-2 text-sm font-medium transition whitespace-nowrap cursor-pointer ${
              !isSignUp
                ? 'bg-[var(--ac)] text-[var(--bg)] shadow-sm'
                : 'text-[var(--mut)] hover:text-[var(--ink)]'
            }`}
          >
            Log in
          </button>
          <button
            type="button"
            onClick={() => switchMode('up')}
            aria-pressed={isSignUp}
            className={`rounded-md py-2 text-sm font-medium transition whitespace-nowrap cursor-pointer ${
              isSignUp
                ? 'bg-[var(--ac)] text-[var(--bg)] shadow-sm'
                : 'text-[var(--mut)] hover:text-[var(--ink)]'
            }`}
          >
            Create account
          </button>
        </div>

        <form key={mode} onSubmit={handleSubmit} className="form-flip mt-4 text-left space-y-3">
          {isSignUp && (
            <label className="block text-xs font-medium text-[var(--mut)]">
              Your name
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                autoComplete="name"
                placeholder="Alex Rivera"
                className="mt-1 w-full rounded-lg border border-[var(--bd)] bg-[var(--bg)] px-3 py-2.5 text-sm text-[var(--ink)] focus:outline-none focus:ring-2 focus:ring-[var(--ac)]"
              />
            </label>
          )}

          <label className="block text-xs font-medium text-[var(--mut)]">
            Email
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="email"
              placeholder="you@example.com"
              className="mt-1 w-full rounded-lg border border-[var(--bd)] bg-[var(--bg)] px-3 py-2.5 text-sm text-[var(--ink)] focus:outline-none focus:ring-2 focus:ring-[var(--ac)]"
            />
          </label>

          <label className="block text-xs font-medium text-[var(--mut)]">
            Password
            <div className="mt-1 flex gap-2">
              <input
                type={showPass ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete={isSignUp ? 'new-password' : 'current-password'}
                placeholder={isSignUp ? 'At least 8 characters' : 'Your password'}
                className="w-full rounded-lg border border-[var(--bd)] bg-[var(--bg)] px-3 py-2.5 text-sm text-[var(--ink)] focus:outline-none focus:ring-2 focus:ring-[var(--ac)]"
              />
              <button
                type="button"
                onClick={() => setShowPass((v) => !v)}
                aria-label={showPass ? 'Hide password' : 'Show password'}
                className="inline-flex shrink-0 items-center justify-center rounded-lg border border-[var(--bd)] bg-[var(--bg)] px-3 text-[var(--mut)] hover:text-[var(--ink)] transition cursor-pointer"
              >
                {showPass ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </label>

          {isSignUp && (
            <div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--bd)]">
                <div
                  className="h-full transition-all duration-300"
                  style={{
                    width: `${pwStrength.score * 20}%`,
                    backgroundColor: strengthColor,
                  }}
                />
              </div>
              {pwStrength.label && (
                <p className="mt-1 text-xs text-[var(--mut)]">{pwStrength.label}</p>
              )}
            </div>
          )}

          <label className="flex items-center gap-2 text-xs text-[var(--mut)] pt-1 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={remember}
              onChange={(e) => setRemember(e.target.checked)}
              className="h-4 w-4 rounded accent-[var(--ac)]"
            />
            Keep me signed in on this device
          </label>

          {error && (
            <p role="alert" className="text-xs font-medium text-[var(--bad)]">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="mt-2 w-full rounded-lg bg-[var(--ac)] py-2.5 px-4 text-sm font-semibold text-[var(--bg)] hover:brightness-110 active:translate-y-px transition disabled:opacity-60 cursor-pointer whitespace-nowrap"
          >
            {submitting ? 'Checking…' : isSignUp ? 'Create account' : 'Log in'}
          </button>
        </form>

        <div className="my-4 flex items-center gap-3 text-xs text-[var(--mut)]">
          <span className="h-px flex-1 bg-[var(--bd)]" />
          <span>or</span>
          <span className="h-px flex-1 bg-[var(--bd)]" />
        </div>

        <button
          type="button"
          onClick={() => onEnter({ email: '', name: 'Guest', isGuest: true }, true)}
          className="w-full rounded-lg border border-[var(--ac)] bg-transparent py-2.5 px-4 text-sm font-semibold text-[var(--ac)] hover:bg-[var(--acs)]/50 transition cursor-pointer whitespace-nowrap"
        >
          Continue as guest
        </button>

        <p className="mt-4 text-xs text-[var(--mut)]">
          Accounts are stored only in this browser. Demo sign-in only, not server-side security.
        </p>
      </div>
    </div>
  );
}
