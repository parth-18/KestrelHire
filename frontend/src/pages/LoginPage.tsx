import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';

export default function LoginPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const navigate = useNavigate();

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError('');
    setLoading(true);
    try {
      const response = await axios.post('/api/v1/auth/login', { email, password });
      localStorage.setItem('token', response.data.token);
      navigate('/dashboard');
    } catch (err: any) {
      setError(err.response?.data?.error || 'We couldn’t sign you in. Check your details and try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="grid min-h-screen bg-white lg:grid-cols-[1.05fr_0.95fr]">
      <section className="relative hidden overflow-hidden bg-kestrel-ink px-12 py-10 text-white lg:flex lg:flex-col xl:px-20">
        <div className="absolute -right-32 top-24 h-[500px] w-[500px] rounded-full border border-white/[0.07]" />
        <div className="absolute -right-16 top-40 h-[360px] w-[360px] rounded-full border border-white/[0.07]" />
        <div className="absolute -bottom-32 -left-28 h-[420px] w-[420px] rounded-full bg-kestrel-forest/40 blur-3xl" />
        <div className="relative z-10 flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-kestrel-amber text-xl font-extrabold text-kestrel-ink">K</div>
          <div><div className="font-[Manrope] text-lg font-extrabold tracking-tight">Kestrel<span className="text-kestrel-amber">Hire</span></div><div className="text-[10px] font-semibold uppercase tracking-[0.18em] text-white/40">Talent workspace</div></div>
        </div>
        <div className="relative z-10 my-auto max-w-xl pb-12">
          <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.06] px-3 py-1.5 text-xs font-medium text-white/65"><span className="h-1.5 w-1.5 rounded-full bg-kestrel-amber" />A calmer way to hire</div>
          <h1 className="font-[Manrope] text-5xl font-extrabold leading-[1.12] tracking-tight xl:text-[58px]">Find the people who move you <span className="text-[#b8d3bd]">forward.</span></h1>
          <p className="mt-6 max-w-md text-base leading-7 text-white/55">Bring every candidate, conversation, and next step into one thoughtful hiring workspace.</p>
          <div className="mt-12 grid max-w-md grid-cols-3 gap-4 border-t border-white/10 pt-6">
            {[['01', 'One clear pipeline'], ['02', 'Thoughtful teamwork'], ['03', 'Better follow-through']].map(([number, caption]) => <div key={number}><div className="text-[11px] font-bold tracking-widest text-kestrel-amber">{number}</div><div className="mt-2 text-xs font-medium leading-relaxed text-white/55">{caption}</div></div>)}
          </div>
        </div>
        <div className="relative z-10 text-xs text-white/35">Kestrel Hire <span className="px-1">·</span> Hiring, with a little more clarity.</div>
      </section>

      <section className="flex min-h-screen items-center justify-center px-5 py-10 sm:px-10">
        <div className="w-full max-w-[420px]">
          <div className="mb-10 flex items-center gap-3 lg:hidden">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-kestrel-ink text-lg font-extrabold text-kestrel-amber">K</div>
            <div><div className="font-[Manrope] font-extrabold text-kestrel-ink">Kestrel<span className="text-kestrel-forest">Hire</span></div><div className="text-[10px] font-semibold uppercase tracking-[0.17em] text-kestrel-muted">Talent workspace</div></div>
          </div>
          <div className="mb-8">
            <div className="mb-2 text-xs font-bold uppercase tracking-[0.16em] text-kestrel-leaf">Welcome back</div>
            <h2 className="font-[Manrope] text-3xl font-extrabold tracking-tight text-kestrel-ink">Sign in to your workspace</h2>
            <p className="mt-2 text-sm leading-6 text-kestrel-muted">Pick up where your team left off.</p>
          </div>

          {error && <div role="alert" className="mb-5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">{error}</div>}

          <form onSubmit={handleSubmit} className="space-y-5">
            <div><label htmlFor="email" className="mb-2 block text-sm font-semibold text-kestrel-ink">Work email</label><input id="email" type="email" autoComplete="username" required value={email} onChange={(event) => setEmail(event.target.value)} className="field" placeholder="you@company.com" /></div>
            <div><div className="mb-2 flex items-center justify-between"><label htmlFor="password" className="text-sm font-semibold text-kestrel-ink">Password</label></div><input id="password" type="password" autoComplete="current-password" required value={password} onChange={(event) => setPassword(event.target.value)} className="field" placeholder="Enter your password" /></div>
            <button type="submit" disabled={loading} className="btn-primary mt-2 w-full py-3">{loading ? 'Signing you in…' : 'Sign in'}<span aria-hidden="true">→</span></button>
          </form>

          <div className="my-7 flex items-center gap-3"><div className="h-px flex-1 bg-kestrel-line" /><span className="text-[10px] font-bold uppercase tracking-[0.15em] text-slate-400">Local demo</span><div className="h-px flex-1 bg-kestrel-line" /></div>
          <div className="rounded-2xl border border-kestrel-line bg-kestrel-canvas/70 p-4">
            <div className="mb-2 flex items-center gap-2 text-xs font-bold text-kestrel-ink"><span className="flex h-6 w-6 items-center justify-center rounded-lg bg-white text-kestrel-forest">✳</span>Try a demo account</div>
            <p className="text-xs leading-relaxed text-kestrel-muted">Admin <span className="mx-1 text-slate-300">·</span> admin@acme.test <span className="mx-1 text-slate-300">·</span> password123</p>
            <button type="button" onClick={() => { setEmail('admin@acme.test'); setPassword('password123'); }} className="mt-3 text-xs font-bold text-kestrel-forest hover:text-kestrel-ink">Use these details <span aria-hidden="true">→</span></button>
          </div>
          <p className="mt-8 text-center text-xs text-slate-400">By signing in, you agree to keep candidate information confidential.</p>
        </div>
      </section>
    </div>
  );
}
