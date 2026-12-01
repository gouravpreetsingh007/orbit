import { useCallback, useEffect, useState } from 'react';
import { api } from '../lib/api';
import { notifyChanged } from './useData';

const KEY = 'orbit-chat';
const load = () => { try { return JSON.parse(localStorage.getItem(KEY)) || []; } catch { return []; } };
const WELCOME = { id: 'welcome', role: 'assistant', content: "Hey! I'm Orbit. Tell me about your money the way you'd text a friend: **\"250 on coffee and 1.2k on Uber\"**, **\"salary 85000 credited\"** or **\"lent 500 to Rahul\"**. You can also ask who owes you, or what's left in your budget." };

const refsOf = (m) => ({ expenses: (m.expenses || []).map((e) => e._id), incomes: (m.incomes || []).map((i) => i._id), loans: (m.loans || []).map((l) => l.ref) });

let shared = null; // keep floating widget and full page in sync
const listeners = new Set();

export function useChat() {
  const [messages, setMessagesState] = useState(() => shared || (shared = load().length ? load() : [WELCOME]));
  const [sending, setSending] = useState(false);

  useEffect(() => { const l = (m) => setMessagesState(m); listeners.add(l); return () => listeners.delete(l); }, []);
  const setMessages = useCallback((updater) => {
    shared = typeof updater === 'function' ? updater(shared) : updater;
    try { localStorage.setItem(KEY, JSON.stringify(shared.slice(-60))); } catch { /* ignore */ }
    listeners.forEach((l) => l(shared));
  }, []);

  const send = useCallback(async (text) => {
    const content = text.trim();
    if (!content || sending) return;
    const user = { id: crypto.randomUUID(), role: 'user', content };
    setMessages((m) => [...m, user]);
    setSending(true);
    try {
      const history = shared.filter((m) => m.id !== 'welcome' && m.id !== user.id).slice(-8).map((m) => ({ role: m.role, content: m.content }));
      const lastLogged = [...shared].reverse().find((m) => m.role === 'assistant' && m.intent === 'log' && !m.undone && (m.expenses?.length || m.incomes?.length || m.loans?.length));
      const r = await api('/chat', { method: 'POST', body: { message: content, history, lastLogged: lastLogged ? refsOf(lastLogged) : undefined } });
      setMessages((m) => {
        const next = r.intent === 'undo' && lastLogged ? m.map((x) => (x.id === lastLogged.id ? { ...x, undone: true } : x)) : m;
        return [...next, { id: crypto.randomUUID(), role: 'assistant', content: r.reply, intent: r.intent, engine: r.engine, expenses: r.expenses, incomes: r.incomes, loans: r.loans, filter: r.filter }];
      });
      if (r.intent === 'log' || r.intent === 'undo') notifyChanged();
    } catch (e) {
      setMessages((m) => [...m, { id: crypto.randomUUID(), role: 'assistant', content: `⚠️ ${e.message}`, error: true }]);
    } finally {
      setSending(false);
    }
  }, [sending, setMessages]);

  const undo = useCallback(async (msg) => {
    await Promise.all([
      ...(msg.expenses || []).map((e) => api(`/expenses/${e._id}`, { method: 'DELETE' }).catch(() => {})),
      ...(msg.incomes || []).map((i) => api(`/income/${i._id}`, { method: 'DELETE' }).catch(() => {})),
      ...(msg.loans || []).map((l) => api(l.ref.paymentId ? `/loans/${l.ref.id}/payments/${l.ref.paymentId}` : `/loans/${l.ref.id}`, { method: 'DELETE' }).catch(() => {})),
    ]);
    setMessages((m) => m.map((x) => (x.id === msg.id ? { ...x, undone: true } : x)));
    notifyChanged();
  }, [setMessages]);

  const clear = useCallback(() => setMessages([WELCOME]), [setMessages]);
  return { messages, sending, send, undo, clear };
}

export const SUGGESTIONS = [
  'Paid 1830 for the electricity bill',
  'Lent 500 to Rahul for dinner',
  'Who owes me money?',
  'How much did I spend on food last month?',
  "What's left in my budget?",
];
