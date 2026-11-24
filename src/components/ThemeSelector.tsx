import React, { useEffect, useState, useRef } from 'react';
import { Sun, Moon, Monitor, Check } from 'lucide-react';

export type ThemeMode = 'light' | 'system' | 'dark';

export const ThemeSelector: React.FC = () => {
  const [themeMode, setThemeMode] = useState<ThemeMode>(() => {
    try {
      const stored = localStorage.getItem('bhasha_deep_theme_mode');
      if (stored === 'light' || stored === 'dark' || stored === 'system') {
        return stored;
      }
    } catch (e) {
      // ignore
    }
    return 'light';
  });

  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const applyTheme = (mode: ThemeMode) => {
      let resolved: 'day' | 'night';
      if (mode === 'system') {
        const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
        resolved = prefersDark ? 'night' : 'day';
      } else if (mode === 'dark') {
        resolved = 'night';
      } else {
        resolved = 'day';
      }
      document.documentElement.setAttribute('data-theme', resolved);
      if (resolved === 'night') {
        document.documentElement.classList.add('dark');
      } else {
        document.documentElement.classList.remove('dark');
      }
    };

    applyTheme(themeMode);

    if (themeMode === 'system') {
      const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
      const listener = (e: MediaQueryListEvent) => {
        const res = e.matches ? 'night' : 'day';
        document.documentElement.setAttribute('data-theme', res);
        if (res === 'night') {
          document.documentElement.classList.add('dark');
        } else {
          document.documentElement.classList.remove('dark');
        }
      };
      mediaQuery.addEventListener('change', listener);
      return () => mediaQuery.removeEventListener('change', listener);
    }
  }, [themeMode]);

  // Click outside to close dropdown
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isOpen]);

  const handleSelectMode = (mode: ThemeMode) => {
    setThemeMode(mode);
    setIsOpen(false);
    try {
      localStorage.setItem('bhasha_deep_theme_mode', mode);
    } catch (e) {
      // ignore
    }
  };

  const getCurrentIcon = () => {
    switch (themeMode) {
      case 'dark':
        return <Moon className="w-4 h-4 text-cyan-400 group-hover:rotate-12 transition-transform" />;
      case 'system':
        return <Monitor className="w-4 h-4 text-cyan-400 group-hover:scale-110 transition-transform" />;
      case 'light':
      default:
        return <Sun className="w-4 h-4 text-amber-500 group-hover:rotate-45 transition-transform" />;
    }
  };

  const getCurrentLabel = () => {
    switch (themeMode) {
      case 'dark':
        return 'Night';
      case 'system':
        return 'System';
      case 'light':
      default:
        return 'Day';
    }
  };

  return (
    <div className="relative inline-block text-left" ref={dropdownRef}>
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        title={`Current Theme: ${getCurrentLabel()}. Click to change theme.`}
        className="flex items-center gap-2 px-3 py-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--primary-subtle)] text-[var(--text)] transition-all text-xs font-semibold shadow-2xs group cursor-pointer"
        aria-expanded={isOpen}
        aria-haspopup="true"
      >
        {getCurrentIcon()}
        <span className="hidden sm:inline text-xs font-medium">{getCurrentLabel()}</span>
      </button>

      {isOpen && (
        <div className="absolute right-0 mt-2 w-40 rounded-2xl bg-[var(--surface)] border border-[var(--border)] shadow-xl py-1.5 z-50 animate-in fade-in zoom-in-95 duration-150">
          <div className="px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-[var(--text-muted)] border-b border-[var(--border)]">
            Appearance
          </div>

          <button
            type="button"
            onClick={() => handleSelectMode('light')}
            className={`w-full flex items-center justify-between px-3 py-2 text-xs font-medium text-left transition-colors cursor-pointer ${
              themeMode === 'light' 
                ? 'bg-[var(--primary-subtle)] text-[var(--primary)] font-bold' 
                : 'text-[var(--text)] hover:bg-[var(--border)]/20'
            }`}
          >
            <div className="flex items-center gap-2">
              <Sun className="w-3.5 h-3.5 text-amber-500" />
              <span>Day (Light)</span>
            </div>
            {themeMode === 'light' && <Check className="w-3.5 h-3.5 text-[var(--primary)]" />}
          </button>

          <button
            type="button"
            onClick={() => handleSelectMode('dark')}
            className={`w-full flex items-center justify-between px-3 py-2 text-xs font-medium text-left transition-colors cursor-pointer ${
              themeMode === 'dark' 
                ? 'bg-[var(--primary-subtle)] text-[var(--primary)] font-bold' 
                : 'text-[var(--text)] hover:bg-[var(--border)]/20'
            }`}
          >
            <div className="flex items-center gap-2">
              <Moon className="w-3.5 h-3.5 text-cyan-400" />
              <span>Night (Dark)</span>
            </div>
            {themeMode === 'dark' && <Check className="w-3.5 h-3.5 text-[var(--primary)]" />}
          </button>

          <button
            type="button"
            onClick={() => handleSelectMode('system')}
            className={`w-full flex items-center justify-between px-3 py-2 text-xs font-medium text-left transition-colors cursor-pointer ${
              themeMode === 'system' 
                ? 'bg-[var(--primary-subtle)] text-[var(--primary)] font-bold' 
                : 'text-[var(--text)] hover:bg-[var(--border)]/20'
            }`}
          >
            <div className="flex items-center gap-2">
              <Monitor className="w-3.5 h-3.5 text-cyan-400" />
              <span>System Auto</span>
            </div>
            {themeMode === 'system' && <Check className="w-3.5 h-3.5 text-[var(--primary)]" />}
          </button>
        </div>
      )}
    </div>
  );
};

export default ThemeSelector;
