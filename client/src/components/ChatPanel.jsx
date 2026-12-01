import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowUp, Bot, Loader2, RotateCcw, Sparkles, Trash2, Undo2 } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useChat, SUGGESTIONS } from '../hooks/useChat';
import { useUI } from '../hooks/useUI';
import { CategoryIcon, cn } from './ui';
import { fmtDay, money } from '../lib/format';
import { qs } from '../lib/api';

/** Render **bold** and line breaks safely without a markdown library. */
function Rich({ text }) {
  return text.split('\n').map((line, i) => (
    <p key={i} className={i ? 'mt-1' : ''}>
      {line.split(/(\*\*[^*]+\*\*)/g).map((part, j) => (part.startsWith('**') && part.endsWith('**') ? <strong key={j} className="font-semibold">{part.slice(2, -2)}</strong> : part))}
    </p>
  ));
}

export default function ChatPanel({ compact = false, onNavigate }) {
  const { messages, sending, send, undo, clear } = useChat();
  const [text, setText] = useState('');
  const endRef = useRef();
  const inputRef = useRef();
  const { openExpense } = useUI();
  const navigate = useNavigate();

  useEffect(() => { endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' }); }, [messages, sending]);
  useEffect(() => { inputRef.current?.focus(); }, []);

  const submit = (e) => { e?.preventDefault(); if (!text.trim()) return; send(text); setText(''); };

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex items-center justify-between border-b border-slate-200/70 px-4 py-3 dark:border-white/[0.06]">
        <div className="flex items-center gap-2.5">
          <div className="relative grid h-9 w-9 place-items-center rounded-xl text-white" style={{ background: 'var(--grad)' }}>
            <Sparkles size={17} />
            <span className="absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full border-2 border-white bg-emerald-400 dark:border-ink-850" />
          </div>
          <div>
            <p className="font-display text-sm font-semibold leading-tight">Orbit Assistant</p>
            <p className="muted text-[11px]">Spending, income, loans · I log it for you</p>
          </div>
        </div>
        <button onClick={clear} className="btn-ghost h-8 w-8 p-0" title="Clear conversation"><Trash2 size={15} /></button>
      </div>

      <div className={cn('flex-1 space-y-3 overflow-y-auto px-4 py-4', compact ? 'min-h-0' : '')}>
        <AnimatePresence initial={false}>
          {messages.map((m) => (
            <motion.div key={m.id} layout initial={{ opacity: 0, y: 12, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={{ type: 'spring', stiffness: 400, damping: 30 }}
              className={cn('flex gap-2', m.role === 'user' ? 'justify-end' : 'justify-start')}>
              {m.role === 'assistant' && <div className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-brand-500/15 text-brand-500"><Bot size={15} /></div>}
              <div className={cn('max-w-[85%] text-sm leading-relaxed', m.role === 'user' ? 'rounded-2xl rounded-br-md px-3.5 py-2 text-white' : 'min-w-0')} style={m.role === 'user' ? { background: 'var(--grad)' } : undefined}>
                {m.role === 'user' ? m.content : (
                  <div className={cn('rounded-2xl rounded-tl-md bg-slate-100 px-3.5 py-2.5 dark:bg-white/[0.05]', m.error && 'text-rose-500')}>
                    <Rich text={m.content} />
                    {m.expenses?.length > 0 && (
                      <div className={cn('mt-2.5 space-y-1.5', m.undone && 'opacity-40 line-through')}>
                        {m.expenses.map((e) => (
                          <button key={e._id} disabled={m.undone} onClick={() => openExpense(e)} className="flex w-full items-center gap-2.5 rounded-xl border border-slate-200 bg-white p-2 text-left transition hover:border-brand-400 dark:border-white/[0.07] dark:bg-ink-900/60">
                            <CategoryIcon category={e.category} size={32} />
                            <div className="min-w-0 flex-1">
                              <p className="truncate text-[13px] font-medium">{e.title}</p>
                              <p className="muted truncate text-[11px]">{e.category?.name} · {fmtDay(e.date)}{e.merchant ? ` · ${e.merchant}` : ''}</p>
                            </div>
                            <span className="num font-mono text-[13px] font-semibold">{money(e.amount)}</span>
                          </button>
                        ))}
                      </div>
                    )}
                    {(m.incomes?.length > 0 || m.loans?.length > 0) && (
                      <div className={cn('mt-2.5 space-y-1.5', m.undone && 'opacity-40 line-through')}>
                        {(m.incomes || []).map((i) => (
                          <div key={i._id} className="flex items-center gap-2.5 rounded-xl border border-slate-200 bg-white p-2 dark:border-white/[0.07] dark:bg-ink-900/60">
                            <div className="grid h-8 w-8 place-items-center rounded-lg bg-emerald-500/15 text-base">💼</div>
                            <div className="min-w-0 flex-1"><p className="truncate text-[13px] font-medium">{i.title}</p><p className="muted text-[11px]">Income · {fmtDay(i.date)}</p></div>
                            <span className="num font-mono text-[13px] font-semibold text-emerald-500">+{money(i.amount)}</span>
                          </div>
                        ))}
                        {(m.loans || []).map((l, k) => (
                          <button key={k} onClick={() => { navigate('/lending'); onNavigate?.(); }} className="flex w-full items-center gap-2.5 rounded-xl border border-slate-200 bg-white p-2 text-left transition hover:border-brand-400 dark:border-white/[0.07] dark:bg-ink-900/60">
                            <div className="grid h-8 w-8 place-items-center rounded-lg bg-cyan-500/15 text-base">{{ lent: '↗️', borrowed: '↙️', received_back: '📥', paid_back: '📤' }[l.action]}</div>
                            <div className="min-w-0 flex-1"><p className="truncate text-[13px] font-medium">{{ lent: `Lent to ${l.person}`, borrowed: `Borrowed from ${l.person}`, received_back: `${l.person} paid you back`, paid_back: `You paid ${l.person} back` }[l.action]}</p><p className="muted text-[11px]">{l.loan.outstanding > 0 ? `${money(l.loan.outstanding)} still open` : 'Settled ✓'}</p></div>
                            <span className="num font-mono text-[13px] font-semibold">{money(l.amount)}</span>
                          </button>
                        ))}
                      </div>
                    )}
                    <div className="mt-2 flex flex-wrap items-center gap-2">
                      {m.intent === 'log' && (m.expenses?.length > 0 || m.incomes?.length > 0 || m.loans?.length > 0) && !m.undone && (
                        <button onClick={() => undo(m)} className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 hover:text-rose-500"><Undo2 size={12} />Undo</button>
                      )}
                      {m.undone && <span className="inline-flex items-center gap-1 text-[11px] text-slate-500"><RotateCcw size={11} />Removed</span>}
                      {m.filter && (
                        <button onClick={() => { const f = m.filter; navigate(`/sheet${qs({ from: f.from?.slice(0, 10), to: f.to?.slice(0, 10), category: f.category, q: f.q })}`); onNavigate?.(); }}
                          className="text-[11px] font-medium text-brand-500 hover:underline">Open in Sheet →</button>
                      )}
                      {m.engine && <span className="ml-auto text-[10px] uppercase tracking-wider text-slate-400">{m.engine === 'ai' ? '✦ Claude' : 'built-in'}</span>}
                    </div>
                  </div>
                )}
              </div>
            </motion.div>
          ))}
        </AnimatePresence>
        {sending && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="flex items-center gap-2">
            <div className="grid h-7 w-7 place-items-center rounded-lg bg-brand-500/15 text-brand-500"><Bot size={15} /></div>
            <div className="flex gap-1 rounded-2xl bg-slate-100 px-4 py-3 dark:bg-white/[0.05]">
              {[0, 1, 2].map((i) => <motion.span key={i} className="h-1.5 w-1.5 rounded-full bg-brand-400" animate={{ y: [0, -4, 0], opacity: [0.4, 1, 0.4] }} transition={{ repeat: Infinity, duration: 0.9, delay: i * 0.15 }} />)}
            </div>
          </motion.div>
        )}
        <div ref={endRef} />
      </div>

      {messages.length <= 2 && (
        <div className="flex gap-2 overflow-x-auto px-4 pb-2">
          {SUGGESTIONS.map((s) => <button key={s} onClick={() => send(s)} className="chip shrink-0 border-slate-200 bg-white text-slate-600 hover:border-brand-400 hover:text-brand-500 dark:border-white/10 dark:bg-white/[0.03] dark:text-slate-300">{s}</button>)}
        </div>
      )}

      <form onSubmit={submit} className="border-t border-slate-200/70 p-3 dark:border-white/[0.06]">
        <div className="flex items-end gap-2 rounded-2xl border border-slate-200 bg-white p-1.5 pl-3.5 transition focus-within:border-brand-500 focus-within:ring-4 focus-within:ring-brand-500/15 dark:border-white/10 dark:bg-white/[0.04]">
          <textarea ref={inputRef} rows={1} value={text} onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); submit(); } }}
            placeholder='Try "uber 340, lunch 220" or "lent 500 to Rahul"' className="max-h-32 flex-1 resize-none bg-transparent py-2 text-sm outline-none placeholder:text-slate-400" />
          <button type="submit" disabled={!text.trim() || sending} className="grid h-9 w-9 shrink-0 place-items-center rounded-xl text-white transition disabled:opacity-40" style={{ background: 'var(--grad)' }} aria-label="Send">
            {sending ? <Loader2 size={16} className="animate-spin" /> : <ArrowUp size={17} />}
          </button>
        </div>
      </form>
    </div>
  );
}
