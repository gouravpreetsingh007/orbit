import { useEffect, useState } from 'react';

export function useTheme() {
  const [theme, setTheme] = useState(() => { try { return localStorage.getItem('orbit-theme') || 'dark'; } catch { return 'dark'; } });
  useEffect(() => {
    const mq = matchMedia('(prefers-color-scheme: dark)');
    const apply = () => {
      const dark = theme === 'dark' || (theme === 'system' && mq.matches);
      document.documentElement.classList.toggle('dark', dark);
      document.querySelector('meta[name=theme-color]')?.setAttribute('content', dark ? '#05050a' : '#f8fafc');
    };
    apply();
    try { localStorage.setItem('orbit-theme', theme); } catch { /* ignore */ }
    mq.addEventListener('change', apply);
    return () => mq.removeEventListener('change', apply);
  }, [theme]);
  const isDark = theme === 'dark' || (theme === 'system' && typeof window !== 'undefined' && matchMedia('(prefers-color-scheme: dark)').matches);
  return { theme, setTheme, isDark, toggle: () => setTheme(isDark ? 'light' : 'dark') };
}
