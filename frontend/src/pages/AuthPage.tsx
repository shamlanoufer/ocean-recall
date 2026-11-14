/**
 * @fileoverview Explorer Login and Registration view.
 * Implements Virtual Identity onboarding using Username + Password only
 * (omitting email collection to uphold NFR-09 data minimization).
 */
import { ArrowLeft, Eye, EyeOff, Lock, Play, User } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api, ApiError } from '../api/client';
import { oceanAudio } from '../audio/oceanAudio';
import { OceanBackdrop } from '../components/OceanBackdrop';
import type { AuthUser } from '../types/game';

interface AuthPageProps {
  mode: 'login' | 'register';
  onAuthSuccess: (user: AuthUser) => Promise<void>;
}

/** Handles client-side pre-validation and credential submission for login or registration. */
export function AuthPage({ mode, onAuthSuccess }: AuthPageProps) {
  const navigate = useNavigate();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const isRegister = mode === 'register';

  const validateClientSide = (): string | null => {
    const trimmed = username.trim();
    if (isRegister) {
      if (trimmed.length < 3 || trimmed.length > 20) {
        return 'Username must be 3 to 20 characters long.';
      }
      if (!/^[A-Za-z0-9_]+$/.test(trimmed)) {
        return 'Username may only contain letters, digits, and underscores.';
      }
      if (password.length < 8) {
        return 'Password must be at least 8 characters long.';
      }
      if (password !== confirmPassword) {
        return 'Passwords do not match.';
      }
    } else {
      if (!trimmed || !password) {
        return 'Please enter your username and password.';
      }
    }
    return null;
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    oceanAudio.unlockAndStart();
    setError(null);

    const validationError = validateClientSide();
    if (validationError) {
      setError(validationError);
      return;
    }

    setSubmitting(true);
    try {
      const response = isRegister
        ? await api.register(username.trim(), password)
        : await api.login(username.trim(), password);

      await onAuthSuccess(response.user);
      oceanAudio.playDiveStart();
      navigate('/expedition');
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError('Unable to sign in right now. Please try again.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <OceanBackdrop overlayClassName="bg-[#05233A]/40">
      <div className="flex-1 flex flex-col px-4 sm:px-8 py-6 max-w-6xl w-full mx-auto">
        <div>
          <button
            type="button"
            onClick={() => {
              oceanAudio.playClick();
              navigate('/');
            }}
            className="inline-flex items-center gap-2 text-sm font-semibold text-white/90 hover:text-white transition-colors px-2 py-1 rounded-lg"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back</span>
          </button>
        </div>

        <div className="flex-1 grid lg:grid-cols-2 gap-8 lg:gap-12 items-center py-6">
          {/* Left Brand Lockup */}
          <div className="text-center lg:text-left flex flex-col items-center lg:items-start">
            <h1 className="select-none leading-[0.95] tracking-tight drop-shadow-[0_8px_24px_rgba(2,20,38,0.55)]">
              <span className="block text-5xl sm:text-6xl font-extrabold text-[#FCE18D]">
                OCEAN
              </span>
              <span className="block text-5xl sm:text-6xl font-extrabold text-white">
                RECALL
              </span>
            </h1>
            <p className="mt-3 text-base sm:text-lg font-medium tracking-wider text-cyan-50/95">
              Observe. Remember. Discover.
            </p>
          </div>

          {/* Right Cream Form Card */}
          <div className="w-full max-w-md mx-auto lg:ml-auto rounded-[28px] bg-[#FDFBF2] text-[#0C243B] border-2 border-cyan-200/70 shadow-2xl p-7 sm:p-9">
            <div className="text-center">
              <h2 className="text-3xl font-extrabold tracking-tight text-[#0A2540]">
                {isRegister ? 'Create your account' : 'Welcome back!'}
              </h2>
              <p className="mt-1.5 text-sm font-medium text-[#117A8B]">
                {isRegister ? 'Your ocean adventure starts here.' : 'Continue your ocean adventure.'}
              </p>
            </div>

            <form onSubmit={handleSubmit} className="mt-6 space-y-4" noValidate>
              {error && (
                <div
                  role="alert"
                  className="rounded-xl bg-rose-50 border border-rose-300 px-4 py-3 text-sm font-medium text-rose-800"
                >
                  {error}
                </div>
              )}

              <div>
                <label htmlFor="auth-username" className="block text-sm font-bold text-[#0A2540] mb-1.5">
                  Username
                </label>
                <div className="relative">
                  <User className="w-4 h-4 text-[#117A8B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="auth-username"
                    type="text"
                    autoComplete="username"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder={isRegister ? 'Choose your explorer name' : 'Enter your username'}
                    className="w-full h-11 pl-10 pr-4 rounded-xl bg-white border border-cyan-700/25 text-sm text-[#0A2540] placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#117A8B]"
                  />
                </div>
                {isRegister && (
                  <p className="mt-1 text-xs text-slate-500">
                    3–20 characters using letters, digits, and underscores only.
                  </p>
                )}
              </div>

              <div>
                <label htmlFor="auth-password" className="block text-sm font-bold text-[#0A2540] mb-1.5">
                  Password
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-[#117A8B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="auth-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete={isRegister ? 'new-password' : 'current-password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={isRegister ? 'Create a password' : 'Enter your password'}
                    className="w-full h-11 pl-10 pr-11 rounded-xl bg-white border border-cyan-700/25 text-sm text-[#0A2540] placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#117A8B]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 w-8 h-8 flex items-center justify-center text-slate-500 hover:text-slate-800"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                {isRegister && (
                  <p className="mt-1 text-xs text-slate-500">Minimum 8 characters.</p>
                )}
              </div>

              {isRegister && (
                <div>
                  <label
                    htmlFor="auth-confirm-password"
                    className="block text-sm font-bold text-[#0A2540] mb-1.5"
                  >
                    Confirm password
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-[#117A8B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="auth-confirm-password"
                      type={showConfirm ? 'text' : 'password'}
                      autoComplete="new-password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Re-enter your password"
                      className="w-full h-11 pl-10 pr-11 rounded-xl bg-white border border-cyan-700/25 text-sm text-[#0A2540] placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#117A8B]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirm((prev) => !prev)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 w-8 h-8 flex items-center justify-center text-slate-500 hover:text-slate-800"
                      aria-label={showConfirm ? 'Hide confirm password' : 'Show confirm password'}
                    >
                      {showConfirm ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full h-12 mt-2 rounded-full bg-gradient-to-b from-[#FCE18D] to-[#E9B034] text-[#2A1D02] font-extrabold text-base shadow-md hover:brightness-105 disabled:opacity-60 transition flex items-center justify-center gap-2 border border-amber-300/70"
              >
                {isRegister && <Play className="w-4 h-4 fill-current" />}
                <span>{submitting ? 'Please wait...' : isRegister ? 'Register' : 'Login'}</span>
              </button>
            </form>

            <div className="mt-6 pt-4 border-t border-slate-200/80 text-center text-sm text-slate-600">
              {isRegister ? (
                <span>
                  Already an explorer?{' '}
                  <Link
                    to="/login"
                    onClick={() => oceanAudio.playClick()}
                    className="font-bold text-[#0F6E82] underline hover:text-[#084C5C]"
                  >
                    Login
                  </Link>
                </span>
              ) : (
                <div className="space-y-2.5">
                  <p>New explorer?</p>
                  <Link
                    to="/register"
                    onClick={() => oceanAudio.playClick()}
                    className="inline-flex items-center justify-center w-full h-11 rounded-full border-2 border-[#117A8B] text-[#0F6E82] font-bold hover:bg-cyan-50 transition-colors"
                  >
                    Register
                  </Link>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </OceanBackdrop>
  );
}
