import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../lib/api';

/** Tiny data hook: fetches `path` and refetches when it changes or when expenses change anywhere. */
export function useData(path, { skip = false } = {}) {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(!skip);
  const ctrl = useRef();

  const load = useCallback(async (silent = false) => {
    if (skip || !path) return;
    ctrl.current?.abort();
    const c = new AbortController(); ctrl.current = c;
    if (!silent) setLoading(true);
    try { const r = await api(path, { signal: c.signal }); setData(r); setError(null); } catch (e) { if (e.name !== 'AbortError') setError(e); } finally { if (!c.signal.aborted) setLoading(false); }
  }, [path, skip]);

  useEffect(() => { load(); return () => ctrl.current?.abort(); }, [load]);
  useEffect(() => {
    const h = () => load(true);
    window.addEventListener('orbit:changed', h);
    return () => window.removeEventListener('orbit:changed', h);
  }, [load]);

  return { data, error, loading, reload: load, setData };
}

/** Let every page know expenses/categories changed. */
export const notifyChanged = () => window.dispatchEvent(new Event('orbit:changed'));
