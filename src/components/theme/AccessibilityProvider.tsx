'use client';

import React, { createContext, useContext, useEffect, useState } from 'react';
import { api } from '@/lib/api';

export type DensityMode = 'comfortable' | 'compact';

export interface AccessibilityContextType {
  density: DensityMode;
  highContrast: boolean;
  dyslexicFont: boolean;
  reducedMotion: boolean;
  setDensity: (density: DensityMode, persistToDb?: boolean) => Promise<void>;
  setHighContrast: (enabled: boolean, persistToDb?: boolean) => Promise<void>;
  setDyslexicFont: (enabled: boolean, persistToDb?: boolean) => Promise<void>;
  setReducedMotion: (enabled: boolean, persistToDb?: boolean) => Promise<void>;
  toggleDensity: () => Promise<void>;
  toggleHighContrast: () => Promise<void>;
  toggleDyslexicFont: () => Promise<void>;
  toggleReducedMotion: () => Promise<void>;
}

const defaultContext: AccessibilityContextType = {
  density: 'comfortable',
  highContrast: false,
  dyslexicFont: false,
  reducedMotion: false,
  setDensity: async () => {},
  setHighContrast: async () => {},
  setDyslexicFont: async () => {},
  setReducedMotion: async () => {},
  toggleDensity: async () => {},
  toggleHighContrast: async () => {},
  toggleDyslexicFont: async () => {},
  toggleReducedMotion: async () => {},
};

const AccessibilityContext = createContext<AccessibilityContextType | undefined>(undefined);

function applyAttributes(density: DensityMode, highContrast: boolean, dyslexicFont: boolean, reducedMotion: boolean) {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.setAttribute('data-density', density);
  root.setAttribute('data-contrast', highContrast ? 'high' : 'standard');
  root.setAttribute('data-font', dyslexicFont ? 'dyslexic' : 'standard');
  root.setAttribute('data-motion', reducedMotion ? 'reduced' : 'standard');

  if (highContrast) {
    root.classList.add('high-contrast');
  } else {
    root.classList.remove('high-contrast');
  }

  if (density === 'compact') {
    root.classList.add('compact');
  } else {
    root.classList.remove('compact');
  }

  if (dyslexicFont) {
    root.classList.add('dyslexic');
  } else {
    root.classList.remove('dyslexic');
  }

  if (reducedMotion) {
    root.classList.add('reduced-motion');
  } else {
    root.classList.remove('reduced-motion');
  }
}

function setCookie(name: string, value: string) {
  if (typeof document === 'undefined') return;
  document.cookie = `${name}=${value}; path=/; max-age=31536000; SameSite=Lax`;
}

interface AccessibilityProviderProps {
  initialDensity?: DensityMode;
  initialHighContrast?: boolean;
  initialDyslexicFont?: boolean;
  initialReducedMotion?: boolean;
  children: React.ReactNode;
}

export function AccessibilityProvider({
  initialDensity = 'comfortable',
  initialHighContrast = false,
  initialDyslexicFont = false,
  initialReducedMotion = false,
  children,
}: AccessibilityProviderProps) {
  const [density, setDensityState] = useState<DensityMode>(initialDensity);
  const [highContrast, setHighContrastState] = useState<boolean>(initialHighContrast);
  const [dyslexicFont, setDyslexicFontState] = useState<boolean>(initialDyslexicFont);
  const [reducedMotion, setReducedMotionState] = useState<boolean>(initialReducedMotion);

  useEffect(() => {
    applyAttributes(density, highContrast, dyslexicFont, reducedMotion);
  }, [density, highContrast, dyslexicFont, reducedMotion]);

  const setDensity = async (newDensity: DensityMode, persistToDb = true) => {
    setDensityState(newDensity);
    setCookie('app_density', newDensity);
    if (typeof document !== 'undefined') {
      document.documentElement.setAttribute('data-density', newDensity);
      if (newDensity === 'compact') {
        document.documentElement.classList.add('compact');
      } else {
        document.documentElement.classList.remove('compact');
      }
    }

    if (persistToDb) {
      try {
        await api.patch('/api/users/me', { densityMode: newDensity.toUpperCase() });
      } catch (err) {
        console.error('Failed to persist density to user profile:', err);
      }
    }
  };

  const setHighContrast = async (enabled: boolean, persistToDb = true) => {
    setHighContrastState(enabled);
    setCookie('app_high_contrast', String(enabled));
    if (typeof document !== 'undefined') {
      document.documentElement.setAttribute('data-contrast', enabled ? 'high' : 'standard');
      if (enabled) {
        document.documentElement.classList.add('high-contrast');
      } else {
        document.documentElement.classList.remove('high-contrast');
      }
    }

    if (persistToDb) {
      try {
        await api.patch('/api/users/me', { highContrast: enabled });
      } catch (err) {
        console.error('Failed to persist highContrast to user profile:', err);
      }
    }
  };

  const setDyslexicFont = async (enabled: boolean, persistToDb = true) => {
    setDyslexicFontState(enabled);
    setCookie('app_dyslexic_font', String(enabled));
    if (typeof document !== 'undefined') {
      document.documentElement.setAttribute('data-font', enabled ? 'dyslexic' : 'standard');
      if (enabled) {
        document.documentElement.classList.add('dyslexic');
      } else {
        document.documentElement.classList.remove('dyslexic');
      }
    }

    if (persistToDb) {
      try {
        await api.patch('/api/users/me', { dyslexicFont: enabled });
      } catch (err) {
        console.error('Failed to persist dyslexicFont to user profile:', err);
      }
    }
  };

  const setReducedMotion = async (enabled: boolean, persistToDb = true) => {
    setReducedMotionState(enabled);
    setCookie('app_reduced_motion', String(enabled));
    if (typeof document !== 'undefined') {
      document.documentElement.setAttribute('data-motion', enabled ? 'reduced' : 'standard');
      if (enabled) {
        document.documentElement.classList.add('reduced-motion');
      } else {
        document.documentElement.classList.remove('reduced-motion');
      }
    }

    if (persistToDb) {
      try {
        await api.patch('/api/users/me', { reducedMotion: enabled });
      } catch (err) {
        console.error('Failed to persist reducedMotion to user profile:', err);
      }
    }
  };

  const toggleDensity = async () => {
    const next = density === 'comfortable' ? 'compact' : 'comfortable';
    await setDensity(next);
  };

  const toggleHighContrast = async () => {
    await setHighContrast(!highContrast);
  };

  const toggleDyslexicFont = async () => {
    await setDyslexicFont(!dyslexicFont);
  };

  const toggleReducedMotion = async () => {
    await setReducedMotion(!reducedMotion);
  };

  return (
    <AccessibilityContext.Provider
      value={{
        density,
        highContrast,
        dyslexicFont,
        reducedMotion,
        setDensity,
        setHighContrast,
        setDyslexicFont,
        setReducedMotion,
        toggleDensity,
        toggleHighContrast,
        toggleDyslexicFont,
        toggleReducedMotion,
      }}
    >
      {children}
    </AccessibilityContext.Provider>
  );
}

export function useAccessibility() {
  const context = useContext(AccessibilityContext);
  return context || defaultContext;
}
