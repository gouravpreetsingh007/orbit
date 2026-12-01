import { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { ChevronDown, LogOut, Menu as MenuIcon, MessageCircle, Moon, Plus, Search, Sun, X } from 'lucide-react';
import Background from './Background';
import Logo from './Logo';
import CommandPalette from './CommandPalette';
import ChatPanel from './ChatPanel';
import { NAV_GROUPS, TABS } from './nav';
import { Menu, cn } from './ui';
import { installFluidEffects } from '../lib/effects';
import ErrorBoundary from './ErrorBoundary';
import { useAuth } from '../hooks/useAuth';
import { useUI } from '../hooks/useUI';
import { useTheme } from '../hooks/useTheme';
import { useChat } from '../hooks/useChat';

export default function Layout() {
  const { user, logout } = useAuth();
  const { openExpense, openForm, chatOpen, setChatOpen } = useUI();
  const [addSheet, setAddSheet] = useState(false);
  const { isDark, toggle } = useTheme();
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [mobileNav, setMobileNav] = useState(false);
  const location = useLocation();
  const { send } = useChat();
  const onAssistant = location.pathname === '/assistant';

  useEffect(() => { setMobileNav(false); setAddSheet(false); }, [location.pathname]);
  useEffect(() => installFluidEffects(), []);
  useEffect(() => {
    if (typeof chatOpen === 'string') { send(chatOpen); setChatOpen(true); }
  }, [chatOpen]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const onKey = (e) => {
      const typing = /input|textarea|select/i.test(e.target.tagName) || e.target.isContentEditable;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setPaletteOpen((o) => !o); }
      else if (!typing && !e.ctrlKey && !e.metaKey && e.key.toLowerCase() === 'n') { e.preventDefault(); openExpense({}); }
      else if (!typing && e.key === '/') { e.preventDefault(); setChatOpen(true); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [openExpense, setChatOpen]);

  const addItems = [
    { label: 'Expense', hint: 'Something you spent', icon: '💸', color: '#8b5cf6', kbd: 'N', onClick: () => openExpense({}) },
    { label: 'Income', hint: 'Salary, freelance, refunds', icon: '💼', color: '#22c55e', onClick: () => openForm('income') },
    { label: 'Lent', hint: 'Money you gave someone', icon: '↗️', color: '#06b6d4', onClick: () => openForm('loan', { direction: 'lent' }) },
    { label: 'Borrowed', hint: 'Money you got from someone', icon: '↙️', color: '#f43f5e', onClick: () => openForm('loan', { direction: 'borrowed' }) },
    { label: 'Split bill', hint: 'Share a bill with friends', icon: '🍕', color: '#f97316', onClick: () => openForm('split') },
    { label: 'Recurring', hint: 'Rent, subscriptions, EMIs', icon: '🔁', color: '#6366f1', onClick: () => openForm('recurring') },
  ];

  const sidebar = (
    <div className="flex h-full flex-col">
      <div className="pt-safe px-5 pb-5 pt-6"><Logo /></div>
      <nav className="flex-1 space-y-5 overflow-y-auto px-3 pb-3">
        {NAV_GROUPS.map((g) => (
          <div key={g.label}>
            <p className="mb-1 px-3 text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-400 dark:text-slate-500">{g.label}</p>
            <div className="space-y-0.5">
              {g.items.map((n) => (
                <NavLink key={n.to} to={n.to} end={n.to === '/'} className={({ isActive }) => cn('group relative flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition',
                  isActive ? 'text-slate-900 dark:text-white' : 'text-slate-500 hover:bg-white/60 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-white/[0.04] dark:hover:text-slate-200')}>
                  {({ isActive }) => (
                    <>
                      {isActive && <motion.span layoutId="nav-active" className="absolute inset-0 rounded-xl bg-white/90 shadow-[inset_0_1px_0_rgba(255,255,255,.9),0_4px_14px_-6px_rgba(15,23,42,.2)] ring-1 ring-slate-200/70 dark:bg-white/[0.07] dark:shadow-[inset_0_1px_0_rgba(255,255,255,.08)] dark:ring-white/[0.08]" transition={{ type: 'spring', stiffness: 500, damping: 38 }} />}
                      {isActive && <motion.span layoutId="nav-dot" className="absolute -left-3 top-1/2 h-5 w-1 -translate-y-1/2 rounded-r-full" style={{ background: 'var(--grad)' }} />}
                      <n.icon size={17} className={cn('relative transition-transform group-hover:scale-110', isActive && 'text-brand-500')} />
                      <span className="relative">{n.label}</span>
                      {n.badge && <span className="relative ml-auto rounded-md bg-brand-500/15 px-1.5 py-0.5 text-[10px] font-bold text-brand-500">{n.badge}</span>}
                    </>
                  )}
                </NavLink>
              ))}
            </div>
          </div>
        ))}
      </nav>
      <div className="m-3 rounded-2xl border border-slate-200/80 bg-white/60 p-3 dark:border-white/[0.06] dark:bg-white/[0.03]">
        <div className="flex items-center gap-3">
          <div className="grid h-9 w-9 place-items-center rounded-full font-display text-sm font-bold text-white" style={{ background: user?.avatarColor || '#8b5cf6' }}>{user?.name?.[0]?.toUpperCase()}</div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold">{user?.name}</p>
            <p className="muted truncate text-xs">{user?.email}</p>
          </div>
          <button onClick={logout} className="btn-ghost h-8 w-8 p-0" title="Sign out"><LogOut size={15} /></button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="relative flex min-h-full">
      <Background />
      <aside className="no-print sticky top-0 hidden h-screen w-64 shrink-0 border-r border-slate-200/70 bg-white/40 backdrop-blur-xl dark:border-white/[0.05] dark:bg-ink-950/40 lg:block">{sidebar}</aside>

      <AnimatePresence>
        {mobileNav && (
          <motion.div className="fixed inset-0 z-40 lg:hidden" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={() => setMobileNav(false)} />
            <motion.aside className="glass-strong absolute inset-y-0 left-0 w-72 rounded-none rounded-r-2xl" initial={{ x: -300 }} animate={{ x: 0 }} exit={{ x: -300 }} transition={{ type: 'spring', stiffness: 400, damping: 38 }}>{sidebar}</motion.aside>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="no-print sticky top-0 z-30 flex items-center gap-3 border-b border-white/60 bg-slate-50/60 px-4 py-3 backdrop-blur-2xl backdrop-saturate-150 [padding-top:max(0.75rem,env(safe-area-inset-top))] dark:border-white/[0.05] dark:bg-ink-950/55 sm:px-6">
          <button className="btn-ghost h-10 w-10 p-0 lg:hidden" onClick={() => setMobileNav(true)} aria-label="Menu"><MenuIcon size={20} /></button>
          <div className="lg:hidden"><Logo size={28} withText={false} /></div>
          <button onClick={() => setPaletteOpen(true)} className="group flex h-10 flex-1 items-center gap-2.5 rounded-xl border border-slate-200 bg-white/70 px-3.5 text-sm text-slate-400 transition hover:border-brand-400 dark:border-white/[0.07] dark:bg-white/[0.03] sm:max-w-md">
            <Search size={16} /><span className="truncate">Search or jump to…</span>
            <kbd className="ml-auto hidden rounded-md border border-slate-200 px-1.5 py-0.5 text-[10px] dark:border-white/10 sm:block">Ctrl K</kbd>
          </button>
          <div className="ml-auto flex items-center gap-2">
            <button onClick={toggle} className="btn-ghost relative h-10 w-10 overflow-hidden p-0" aria-label="Toggle theme">
              <AnimatePresence mode="wait" initial={false}>
                <motion.span key={isDark ? 'moon' : 'sun'} initial={{ y: -20, rotate: -90, opacity: 0 }} animate={{ y: 0, rotate: 0, opacity: 1 }} exit={{ y: 20, rotate: 90, opacity: 0 }} transition={{ duration: 0.25 }}>
                  {isDark ? <Moon size={18} /> : <Sun size={18} />}
                </motion.span>
              </AnimatePresence>
            </button>
            <div className="hidden sm:block">
              <Menu items={addItems} trigger={({ open, toggle: t }) => (
                <div className="flex">
                  <button onClick={() => openExpense({})} className="btn-primary h-10 rounded-r-none pr-3"><Plus size={17} />Add expense</button>
                  <button onClick={t} className="btn-primary h-10 rounded-l-none border-l border-white/25 px-2" aria-label="More ways to add"><ChevronDown size={16} className={cn('transition', open && 'rotate-180')} /></button>
                </div>
              )} />
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 px-4 pb-28 pt-6 sm:px-6 lg:px-8 lg:py-8">
          {/* Plain CSS fade-in: content is always visible even if animations are paused or disabled. */}
          <div key={location.pathname} className="animate-page-in">
            <ErrorBoundary key={location.pathname}>
              <Outlet />
            </ErrorBoundary>
          </div>
        </main>
      </div>

      {/* Phone tab bar */}
      <nav className="no-print pb-safe fixed inset-x-0 bottom-0 z-40 border-t border-white/60 bg-white/65 backdrop-blur-2xl backdrop-saturate-150 dark:border-white/[0.06] dark:bg-ink-950/65 lg:hidden">
        <div className="mx-auto grid h-16 max-w-md grid-cols-5 items-center px-2">
          {TABS.map((t) => (t ? (
            <NavLink key={t.to} to={t.to} end={t.to === '/'} className={({ isActive }) => cn('relative flex flex-col items-center gap-0.5 py-1 text-[10px] font-medium transition', isActive ? 'text-brand-500' : 'text-slate-500 dark:text-slate-400')}>
              {({ isActive }) => (
                <>
                  {isActive && <motion.span layoutId="tab-active" className="absolute -top-[9px] h-[3px] w-8 rounded-full" style={{ background: 'var(--grad)' }} transition={{ type: 'spring', stiffness: 500, damping: 36 }} />}
                  <motion.span animate={{ scale: isActive ? 1.12 : 1 }} transition={{ type: 'spring', stiffness: 500, damping: 25 }}><t.icon size={21} /></motion.span>
                  {t.label}
                </>
              )}
            </NavLink>
          ) : (
            <div key="add" className="flex justify-center">
              <motion.button whileTap={{ scale: 0.9 }} onClick={() => setAddSheet(true)} className="-mt-6 grid h-14 w-14 place-items-center rounded-2xl text-white shadow-glow" style={{ background: 'var(--grad)' }} aria-label="Add">
                <Plus size={26} />
              </motion.button>
            </div>
          )))}
        </div>
      </nav>

      {/* Phone add sheet */}
      <AnimatePresence>
        {addSheet && (
          <motion.div className="fixed inset-0 z-50 lg:hidden" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={() => setAddSheet(false)} />
            <motion.div className="glass-strong pb-safe absolute inset-x-0 bottom-0 rounded-b-none rounded-t-3xl p-5" initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%' }} transition={{ type: 'spring', stiffness: 420, damping: 38 }}
              drag="y" dragConstraints={{ top: 0, bottom: 0 }} dragElastic={{ top: 0, bottom: 0.6 }} onDragEnd={(_, i) => { if (i.offset.y > 80 || i.velocity.y > 500) setAddSheet(false); }}>
              <div className="mx-auto mb-4 h-1.5 w-10 rounded-full bg-slate-300 dark:bg-white/20" />
              <div className="grid grid-cols-3 gap-3">
                {addItems.map((it, i) => (
                  <motion.button key={it.label} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.03 * i, type: 'spring', stiffness: 400, damping: 28 }}
                    onClick={() => { setAddSheet(false); it.onClick(); }} className="flex flex-col items-center gap-2 rounded-2xl border border-white/70 bg-white/60 p-3 text-xs font-medium active:scale-95 dark:border-white/10 dark:bg-white/[0.04]">
                    <span className="grid h-11 w-11 place-items-center rounded-xl text-xl" style={{ background: `${it.color}1f` }}>{it.icon}</span>
                    {it.label}
                  </motion.button>
                ))}
              </div>
              <button onClick={() => { setAddSheet(false); setChatOpen(true); }} className="btn-outline mt-4 w-full"><MessageCircle size={16} />Or just type it to the assistant</button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Floating assistant */}
      {!onAssistant && (
        <div className={cn('no-print fixed bottom-24 right-4 z-40 lg:bottom-5 lg:right-5', !chatOpen && 'hidden lg:block')}>
          <AnimatePresence>
            {chatOpen && (
              <motion.div className="glass-strong absolute bottom-16 right-0 flex h-[min(620px,calc(100dvh-12rem))] lg:h-[min(620px,calc(100vh-7rem))] w-[min(400px,calc(100vw-2.5rem))] origin-bottom-right flex-col overflow-hidden"
                initial={{ opacity: 0, scale: 0.85, y: 20 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.9, y: 10 }} transition={{ type: 'spring', stiffness: 380, damping: 30 }}>
                <ChatPanel compact onNavigate={() => setChatOpen(false)} />
              </motion.div>
            )}
          </AnimatePresence>
          <motion.button onClick={() => setChatOpen(!chatOpen)} whileHover={{ scale: 1.06 }} whileTap={{ scale: 0.94 }}
            className="relative grid h-14 w-14 place-items-center rounded-2xl text-white shadow-glow" style={{ background: 'var(--grad)' }} aria-label="Open assistant">
            {!chatOpen && <span className="absolute inset-0 animate-ping rounded-2xl bg-fuchsia-500/30 [animation-duration:2.5s]" />}
            <AnimatePresence mode="wait" initial={false}>
              <motion.span key={chatOpen ? 'x' : 'c'} initial={{ rotate: -90, opacity: 0 }} animate={{ rotate: 0, opacity: 1 }} exit={{ rotate: 90, opacity: 0 }}>
                {chatOpen ? <X size={22} /> : <MessageCircle size={22} />}
              </motion.span>
            </AnimatePresence>
          </motion.button>
        </div>
      )}
      <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} />
    </div>
  );
}
