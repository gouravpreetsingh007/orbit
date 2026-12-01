import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ChevronLeft, ChevronRight, Download, ExternalLink, RotateCw, X, ZoomIn, ZoomOut } from 'lucide-react';
import { fileUrl } from '../lib/api';
import { fmtDate, money, fileSize } from '../lib/format';

/** Full-screen preview for images and PDFs. state = { items: [{ expense, attachment }], index } */
export default function InvoiceViewer({ state, onClose, onChange }) {
  const [zoom, setZoom] = useState(1);
  const [rot, setRot] = useState(0);
  const item = state?.items[state.index];

  useEffect(() => { setZoom(1); setRot(0); }, [state?.index]);
  useEffect(() => {
    if (!state) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowRight') go(1);
      if (e.key === 'ArrowLeft') go(-1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const go = (d) => state && state.items.length > 1 && onChange({ ...state, index: (state.index + d + state.items.length) % state.items.length });

  return (
    <AnimatePresence>
      {item && (
        <motion.div className="fixed inset-0 z-[60] flex flex-col bg-black/90 backdrop-blur-md" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          <div className="flex items-center justify-between gap-4 px-4 py-3 text-white sm:px-6">
            <div className="min-w-0">
              <p className="truncate font-display font-semibold">{item.expense.title} · {money(item.expense.amount)}</p>
              <p className="truncate text-xs text-white/60">{item.attachment.originalName} · {fileSize(item.attachment.size)} · {fmtDate(item.expense.date)}{state.items.length > 1 && ` · ${state.index + 1} of ${state.items.length}`}</p>
            </div>
            <div className="flex items-center gap-1">
              {item.attachment.mimeType !== 'application/pdf' && (
                <>
                  <IconBtn onClick={() => setZoom((z) => Math.max(0.5, z - 0.25))} label="Zoom out"><ZoomOut size={18} /></IconBtn>
                  <IconBtn onClick={() => setZoom((z) => Math.min(4, z + 0.25))} label="Zoom in"><ZoomIn size={18} /></IconBtn>
                  <IconBtn onClick={() => setRot((r) => r + 90)} label="Rotate"><RotateCw size={18} /></IconBtn>
                </>
              )}
              <a href={fileUrl(item.expense._id, item.attachment._id)} target="_blank" rel="noreferrer" className="grid h-10 w-10 place-items-center rounded-xl hover:bg-white/10" title="Open in new tab"><ExternalLink size={18} /></a>
              <a href={fileUrl(item.expense._id, item.attachment._id, true)} className="grid h-10 w-10 place-items-center rounded-xl hover:bg-white/10" title="Download"><Download size={18} /></a>
              <IconBtn onClick={onClose} label="Close"><X size={20} /></IconBtn>
            </div>
          </div>
          <div className="relative flex flex-1 items-center justify-center overflow-hidden px-4 pb-6" onClick={(e) => e.target === e.currentTarget && onClose()}>
            {state.items.length > 1 && <NavBtn side="left" onClick={() => go(-1)}><ChevronLeft /></NavBtn>}
            <AnimatePresence mode="wait">
              <motion.div key={item.attachment._id} initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.96 }} className="flex h-full w-full items-center justify-center">
                {item.attachment.mimeType === 'application/pdf'
                  ? <iframe title="Invoice PDF" src={fileUrl(item.expense._id, item.attachment._id)} className="h-full w-full max-w-4xl rounded-xl bg-white" />
                  : <img src={fileUrl(item.expense._id, item.attachment._id)} alt={item.attachment.originalName} draggable={false}
                      className="max-h-full max-w-full rounded-lg object-contain shadow-2xl transition-transform duration-300" style={{ transform: `scale(${zoom}) rotate(${rot}deg)` }} />}
              </motion.div>
            </AnimatePresence>
            {state.items.length > 1 && <NavBtn side="right" onClick={() => go(1)}><ChevronRight /></NavBtn>}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

const IconBtn = ({ children, onClick, label }) => <button onClick={onClick} title={label} aria-label={label} className="grid h-10 w-10 place-items-center rounded-xl hover:bg-white/10">{children}</button>;
const NavBtn = ({ children, onClick, side }) => (
  <button onClick={onClick} className={`absolute ${side === 'left' ? 'left-3 sm:left-6' : 'right-3 sm:right-6'} z-10 grid h-12 w-12 place-items-center rounded-full bg-white/10 text-white backdrop-blur hover:bg-white/20`}>{children}</button>
);
