import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertCircle, CheckCircle2, Loader2, Terminal } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export const AuthPage: React.FC = () => {
  const { login, register } = useAuth();
  const navigate = useNavigate();
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setSubmitting(true);

    try {
      if (mode === 'login') {
        await login(email.trim(), password);
        navigate('/', { replace: true });
      } else {
        const res = await register(email.trim(), password, fullName.trim());
        if (res.needsEmailConfirm) {
          setNotice('Account created! Please check your email to confirm your account, then sign in.');
          setMode('login');
        } else {
          navigate('/', { replace: true });
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#090a0d] px-4 py-12">
      <div className="w-full max-w-md rounded-xl border border-white/[0.08] bg-[#13161d] p-6 shadow-2xl">
        <div className="mb-6 flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#5e6ad2]/20 text-[#8a94f2] ring-1 ring-[#5e6ad2]/40">
            <Terminal className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-base font-semibold text-[#eef0f4]">AI Workspace</h1>
            <p className="text-xs text-[#9aa2b1]">NexusAI Labs — Engineering Portal</p>
          </div>
        </div>

        <div className="mb-5 grid grid-cols-2 rounded-lg border border-white/[0.07] bg-[#0e1015] p-1">
          <button
            type="button"
            onClick={() => {
              setMode('login');
              setError(null);
            }}
            className={`rounded-md py-1.5 text-xs font-medium transition ${
              mode === 'login' ? 'bg-[#1f2430] text-[#eef0f4]' : 'text-[#9aa2b1] hover:text-[#eef0f4]'
            }`}
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('register');
              setError(null);
            }}
            className={`rounded-md py-1.5 text-xs font-medium transition ${
              mode === 'register' ? 'bg-[#1f2430] text-[#eef0f4]' : 'text-[#9aa2b1] hover:text-[#eef0f4]'
            }`}
          >
            Join as Junior Engineer
          </button>
        </div>

        {error && (
          <div className="mb-4 flex items-start gap-2 rounded-lg border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-300">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {notice && (
          <div className="mb-4 flex items-start gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-300">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{notice}</span>
          </div>
        )}

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          {mode === 'register' && (
            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#9aa2b1]">Full Name</label>
              <input
                type="text"
                required
                minLength={2}
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Alex Morgan"
                className="w-full rounded-lg border border-white/[0.1] bg-[#0e1015] px-3 py-2 text-sm text-[#eef0f4] placeholder-[#646c7d] focus:border-[#5e6ad2] focus:outline-none"
              />
            </div>
          )}

          <div>
            <label className="mb-1.5 block text-xs font-medium text-[#9aa2b1]">Work Email</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="engineer@nexusai.dev"
              className="w-full rounded-lg border border-white/[0.1] bg-[#0e1015] px-3 py-2 text-sm text-[#eef0f4] placeholder-[#646c7d] focus:border-[#5e6ad2] focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-[#9aa2b1]">Password</label>
            <input
              type="password"
              required
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Minimum 8 characters"
              className="w-full rounded-lg border border-white/[0.1] bg-[#0e1015] px-3 py-2 text-sm text-[#eef0f4] placeholder-[#646c7d] focus:border-[#5e6ad2] focus:outline-none"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#5e6ad2] px-4 py-2.5 text-sm font-medium text-white transition hover:bg-[#6f7bf0] disabled:opacity-60"
          >
            {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
            {mode === 'login' ? 'Enter Engineering Workspace' : 'Create Engineer Account'}
          </button>
        </form>
      </div>
    </div>
  );
};
