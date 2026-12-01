import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Lightbulb } from 'lucide-react';
import { useData } from '../hooks/useData';
import { Skeleton, cn } from './ui';

const TONES = {
  good: 'from-emerald-500/15 to-emerald-500/0 border-emerald-500/20',
  warn: 'from-amber-500/15 to-amber-500/0 border-amber-500/25',
  danger: 'from-rose-500/20 to-rose-500/0 border-rose-500/25',
  info: 'from-brand-500/15 to-brand-500/0 border-brand-500/20',
};

export default function Insights({ limit = 6, title = 'Smart suggestions' }) {
  const { data, loading } = useData('/analytics/insights');
  if (loading && !data) return <div className="grid gap-4 md:grid-cols-3"><Skeleton className="h-28" /><Skeleton className="h-28" /><Skeleton className="h-28" /></div>;
  const items = (data?.insights || []).slice(0, limit);
  if (!items.length) return null;
  return (
    <div>
      <div className="mb-3 flex items-center gap-2"><Lightbulb size={16} className="text-amber-400" /><h3 className="font-display font-semibold">{title}</h3></div>
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {items.map((it, i) => (
          <motion.div key={it.title} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.06 }} whileHover={{ y: -3 }}
            className={cn('relative overflow-hidden rounded-2xl border bg-gradient-to-br p-4 backdrop-blur-xl', TONES[it.tone] || TONES.info)}>
            <div className="flex gap-3">
              <span className="text-2xl leading-none">{it.icon}</span>
              <div className="min-w-0">
                <p className="text-sm font-semibold">{it.title}</p>
                <p className="muted mt-1 text-[13px] leading-relaxed">{it.body}</p>
                {it.action && <Link to={it.action.to} className="mt-2 inline-block text-xs font-semibold text-brand-500 hover:underline">{it.action.label} →</Link>}
              </div>
            </div>
          </motion.div>
        ))}
      </div>
    </div>
  );
}
