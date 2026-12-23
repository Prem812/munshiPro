// src/hooks/useDarkMode.js
import { useState, useEffect, useCallback } from 'react';

export function useDarkMode() {
  const [isDark, setIsDark] = useState(() => {
    try {
      const saved = localStorage.getItem('munshi_dark_mode');
      if (saved !== null) return saved === 'true';
      return window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false;
    } catch {
      return false;
    }
  });

  useEffect(() => {
    const root = document.documentElement;
    if (isDark) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      localStorage.setItem('munshi_dark_mode', String(isDark));
    } catch {}
  }, [isDark]);

  // Listen for changes from other tabs
  useEffect(() => {
    const handler = (e) => {
      if (e.key === 'munshi_dark_mode') {
        setIsDark(e.newValue === 'true');
      }
    };
    window.addEventListener('storage', handler);
    return () => window.removeEventListener('storage', handler);
  }, []);

  const toggle   = useCallback(() => setIsDark(v => !v), []);
  const setLight = useCallback(() => setIsDark(false), []);
  const setDark  = useCallback(() => setIsDark(true), []);

  return { isDark, toggle, setLight, setDark };
}

export default useDarkMode;