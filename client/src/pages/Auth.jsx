import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ArrowRight, Loader2, Lock, Mail, User } from 'lucide-react';
import Background from '../components/Background';
import Logo from '../components/Logo';
import { useAuth } from '../hooks/useAuth';
import { CURRENCIES } from '../lib/format';

const FLOATERS = [
  { e: '🍜', t: 'Ramen', a: '₹480', x: '8%', y: '18%', d: 0 },
  { e: '🎧', t: 'Headphones', a: '₹3,499', x: '70%', y: '12%', d: 0.6 },
  { e: '🚕', t: 'Uber', a: '₹340', x: '78%', y: '70%', d: 1.2 },
  { e: '🛒', t: 'Groceries', a: '₹1,850', x: '12%', y: '74%', d: 1.8 },
];

export default function Auth({ mode }) {
  const isLogin = mode === 'login';
  const { login, register } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [form, setForm] = useState({ name: '', email: '', password: '', currency: 'INR' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  async function submit(e) {
    e.preventDefault();
    setError(''); setBusy(true);
    try {
      if (isLogin) await login(form.email, form.password);
      else await register(form);
      navigate(location.state?.from || '/', { replace: true });
    } catch (err) { setError(err.message); } finally { setBusy(false); }
  }

  return (
    <div className="relative grid min-h-screen lg:grid-cols-2">
      <Background />
      <div className="relative hidden overflow-hidden lg:block">
        <div className="absolute inset-0 flex flex-col justify-between p-12">
          <Logo size={40} />
          <div>
            <motion.h1 initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }} className="font-display text-5xl font-bold leading-[1.05] tracking-tight xl:text-6xl">
              Every rupee,<br /><span className="text-grad">in orbit.</span>
            </motion.h1>
            <motion.p initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 }} className="muted mt-5 max-w-md text-lg">
              Log spending by just typing it, attach invoices, plan budgets and watch your money move in real time.
            </motion.p>
          </div>
          <p className="muted text-sm">Runs on your machine · Your data stays in your MongoDB</p>
        </div>
        {FLOATERS.map((f) => (
          <motion.div key={f.t} className="glass absolute flex items-center gap-3 px-4 py-3" style={{ left: f.x, top: f.y }}
            initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1, y: [0, -14, 0] }}
            transition={{ opacity: { delay: 0.4 + f.d * 0.3 }, scale: { delay: 0.4 + f.d * 0.3 }, y: { repeat: Infinity, duration: 6, delay: f.d, ease: 'easeInOut' } }}>
            <span className="text-2xl">{f.e}</span>
            <div><p className="text-sm font-semibold">{f.t}</p><p className="num font-mono text-xs text-brand-500">{f.a}</p></div>
          </motion.div>
        ))}
      </div>

      <div className="flex items-center justify-center px-5 py-12">
        <motion.div initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ type: 'spring', stiffness: 200, damping: 24 }} className="glass w-full max-w-md p-8">
          <div className="mb-6 lg:hidden"><Logo /></div>
          <h2 className="font-display text-2xl font-bold">{isLogin ? 'Welcome back' : 'Create your account'}</h2>
          <p className="muted mt-1 text-sm">{isLogin ? 'Sign in to see where your money went.' : 'Takes ten seconds. Categories are set up for you.'}</p>

          <form onSubmit={submit} className="mt-7 space-y-4">
            {!isLogin && (
              <Field icon={User}><input className="input pl-10" placeholder="Your name" value={form.name} onChange={set('name')} autoComplete="name" required /></Field>
            )}
            <Field icon={Mail}><input className="input pl-10" type="email" placeholder="Email" value={form.email} onChange={set('email')} autoComplete="email" required /></Field>
            <Field icon={Lock}><input className="input pl-10" type="password" placeholder="Password" value={form.password} onChange={set('password')} autoComplete={isLogin ? 'current-password' : 'new-password'} minLength={isLogin ? 1 : 6} required /></Field>
            {!isLogin && (
              <div>
                <label className="label">Currency</label>
                <select className="input" value={form.currency} onChange={set('currency')}>{CURRENCIES.map((c) => <option key={c}>{c}</option>)}</select>
              </div>
            )}
            {error && <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="rounded-xl bg-rose-500/10 px-3 py-2 text-sm text-rose-500">{error}</motion.p>}
            <button className="btn-primary w-full py-3" disabled={busy}>
              {busy ? <Loader2 size={18} className="animate-spin" /> : <>{isLogin ? 'Sign in' : 'Create account'}<ArrowRight size={17} /></>}
            </button>
          </form>

          <p className="muted mt-6 text-center text-sm">
            {isLogin ? 'New here? ' : 'Already have an account? '}
            <Link to={isLogin ? '/register' : '/login'} className="font-semibold text-brand-500 hover:underline">{isLogin ? 'Create an account' : 'Sign in'}</Link>
          </p>
        </motion.div>
      </div>
    </div>
  );
}

function Field({ icon: Icon, children }) {
  return <div className="relative"><Icon size={16} className="pointer-events-none absolute left-3.5 top-1/2 z-10 -translate-y-1/2 text-slate-400" />{children}</div>;
}
