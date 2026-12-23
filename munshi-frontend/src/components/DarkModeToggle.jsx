import React from 'react';
import { Moon, Sun } from 'lucide-react';
import { useDarkMode } from '../hooks/useDarkMode';

export default function DarkModeToggle({ className = '' }) {
  const { isDark, toggle } = useDarkMode();

  return (
    <button
      onClick={toggle}
      title={isDark ? 'Light mode karo' : 'Dark mode karo'}
      className={`flex items-center gap-2 px-3 py-2 rounded-xl transition-all text-sm font-medium
        ${isDark
          ? 'bg-slate-700 text-amber-300 hover:bg-slate-600'
          : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
        } ${className}`}
    >
      {isDark
        ? <><Sun size={16} /> Light Mode</>
        : <><Moon size={16} /> Dark Mode</>
      }
    </button>
  );
}