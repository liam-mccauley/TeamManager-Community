'use client';

import React, { createContext, useContext, useEffect, useState } from 'react';
import { api } from '@/lib/api';

export type Theme = 'light' | 'dark' | 'system';
export type ResolvedTheme = 'light' | 'dark';

export interface ThemeContextType {
  theme: Theme;
  resolvedTheme: ResolvedTheme;
  setTheme: (theme: Theme, persistToDb?: boolean) => Promise<void>;
  toggleTheme: () => Promise<void>;
}

const defaultContext: ThemeContextType = {
  theme: 'dark',
  resolvedTheme: 'dark',
  setTheme: async () => {},
  toggleTheme: async () => {},
};

const ThemeContext = createContext<ThemeContextType | undefined>(undefined);

export function ThemeProvider({
  initialTheme = 'dark',
  children,
}: {
  initialTheme?: Theme;
  children: React.ReactNode;
}) {
  const [theme, setThemeState] = useState<Theme>(initialTheme);
  const [resolvedTheme, setResolvedTheme] = useState<ResolvedTheme>(() => {
    if (initialTheme === 'system') {
      if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
        return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
      }
      return 'dark';
    }
    return initialTheme === 'light' ? 'light' : 'dark';
  });

  const getSystemTheme = (): ResolvedTheme => {
    if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
      return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    }
    return 'dark';
  };

  const applyThemeClass = (effectiveTheme: ResolvedTheme) => {
    if (typeof document !== 'undefined') {
      const root = document.documentElement;
      if (effectiveTheme === 'dark') {
        root.classList.add('dark');
      } else {
        root.classList.remove('dark');
      }
    }
  };

  const setCookie = (t: Theme) => {
    if (typeof document !== 'undefined') {
      document.cookie = `app_theme=${t}; path=/; max-age=31536000; SameSite=Lax`;
    }
  };

  const setTheme = async (newTheme: Theme, persistToDb = true) => {
    setThemeState(newTheme);
    const effective = newTheme === 'system' ? getSystemTheme() : newTheme;
    setResolvedTheme(effective);
    applyThemeClass(effective);
    setCookie(newTheme);

    if (persistToDb) {
      try {
        await api.patch('/api/users/me', { theme: newTheme });
      } catch (err) {
        console.error('Failed to persist theme to profile in DB:', err);
      }
    }
  };

  const toggleTheme = async () => {
    let nextTheme: Theme;
    if (theme === 'system') {
      nextTheme = 'light';
    } else if (theme === 'light') {
      nextTheme = 'dark';
    } else {
      nextTheme = 'system';
    }
    await setTheme(nextTheme);
  };

  useEffect(() => {
    if (typeof window === 'undefined') return;

    if (theme !== 'system' || typeof window.matchMedia !== 'function') {
      const fallback = theme === 'system' ? 'dark' : theme;
      applyThemeClass(fallback);
      setResolvedTheme(fallback);
      return;
    }

    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
    const handleMediaChange = (e: MediaQueryListEvent | MediaQueryList) => {
      const effective: ResolvedTheme = e.matches ? 'dark' : 'light';
      setResolvedTheme(effective);
      applyThemeClass(effective);
    };

    const effective = mediaQuery.matches ? 'dark' : 'light';
    setResolvedTheme(effective);
    applyThemeClass(effective);

    if (mediaQuery.addEventListener) {
      mediaQuery.addEventListener('change', handleMediaChange);
      return () => mediaQuery.removeEventListener('change', handleMediaChange);
    } else {
      mediaQuery.addListener(handleMediaChange);
      return () => mediaQuery.removeListener(handleMediaChange);
    }
  }, [theme]);

  // Keep DOM class in sync with resolvedTheme reliably, and protect against React attribute stripping
  useEffect(() => {
    applyThemeClass(resolvedTheme);

    if (typeof document === 'undefined' || typeof MutationObserver === 'undefined') return;

    const observer = new MutationObserver(() => {
      const hasDark = document.documentElement.classList.contains('dark');
      const shouldHaveDark = resolvedTheme === 'dark';
      if (hasDark !== shouldHaveDark) {
        applyThemeClass(resolvedTheme);
      }
    });

    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['class'],
    });

    return () => observer.disconnect();
  }, [resolvedTheme]);

  return (
    <ThemeContext.Provider value={{ theme, resolvedTheme, setTheme, toggleTheme }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const context = useContext(ThemeContext);
  return context || defaultContext;
}
