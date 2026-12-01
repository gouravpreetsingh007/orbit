import { motion } from 'framer-motion';
import ChatPanel from '../components/ChatPanel';
import { useData } from '../hooks/useData';
import { Card } from '../components/ui';

const TIPS = [
  ['Log anything', '“lunch 240 cash”, “paid 1830 for electricity”, “2k on a jacket”'],
  ['Income', '“salary 85000 credited”, “got 12k for the logo project”'],
  ['Lending', '“lent 500 to Rahul”, “borrowed 2k from Aman”, “Rahul paid me back 200”'],
  ['Several at once', '“uber 340, coffee 180 and groceries 1500 at Blinkit”'],
  ['Past dates', '“yesterday”, “last friday”, “on 3rd Nov”, “2 days ago”'],
  ['Ask questions', '“How much on food last month?”, “Who owes me?”, “How much did I earn this month?”'],
  ['Fix mistakes', 'Say “undo” or hit Undo under any logged item'],
];

export default function Assistant() {
  const { data } = useData('/chat/status');
  return (
    <div className="grid gap-5 lg:grid-cols-[1fr_300px]">
      <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="glass flex h-[calc(100dvh-12.5rem)] min-h-[420px] lg:h-[calc(100vh-9rem)] lg:min-h-[520px] flex-col overflow-hidden p-0">
        <ChatPanel />
      </motion.div>
      <div className="space-y-4">
        <Card>
          <p className="muted text-[11px] font-semibold uppercase tracking-wider">Engine</p>
          <p className="mt-1 font-display font-semibold">{data?.ai ? '✦ Claude AI' : 'Built-in · free & offline'}</p>
          <p className="muted mt-1 text-xs">{data?.ai ? 'Understands free-form messages, context and follow-ups.' : 'Runs entirely on your computer. Nothing you type is sent anywhere.'}</p>
        </Card>
        <Card className="space-y-3">
          <p className="muted text-[11px] font-semibold uppercase tracking-wider">What you can say</p>
          {TIPS.map(([t, b]) => <div key={t}><p className="text-sm font-medium">{t}</p><p className="muted text-xs">{b}</p></div>)}
          <p className="muted border-t border-slate-200/70 pt-3 text-xs dark:border-white/[0.06]">Shortcut: press <kbd className="rounded border border-slate-300 px-1 dark:border-white/20">/</kbd> on any page to open the assistant.</p>
        </Card>
      </div>
    </div>
  );
}
