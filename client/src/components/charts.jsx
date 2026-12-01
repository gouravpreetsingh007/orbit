import { money } from '../lib/format';

export function ChartTooltip({ active, payload, label, labelFormat }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="glass-strong px-3 py-2 text-xs">
      {label !== undefined && <p className="muted mb-1">{labelFormat ? labelFormat(label) : label}</p>}
      {payload.map((p) => (
        <p key={p.dataKey || p.name} className="flex items-center gap-2 font-semibold">
          <span className="h-2 w-2 rounded-full" style={{ background: p.payload?.color || p.color || p.fill }} />
          {p.payload?.name && !label ? `${p.payload.name}: ` : ''}<span className="num font-mono">{money(p.value)}</span>
        </p>
      ))}
    </div>
  );
}

export const axisProps = { tick: { fontSize: 11, fill: '#94a3b8' }, axisLine: false, tickLine: false };
