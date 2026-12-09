import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, act } from '@testing-library/react';
import { ThemeProvider, useTheme } from '@/components/theme/ThemeProvider';

vi.mock('@/lib/api', () => ({
  api: {
    patch: vi.fn().mockResolvedValue({ success: true }),
  },
}));

function ThemeConsumer() {
  const { theme, resolvedTheme, setTheme, toggleTheme } = useTheme();
  return (
    <div>
      <span data-testid="theme">{theme}</span>
      <span data-testid="resolvedTheme">{resolvedTheme}</span>
      <button data-testid="btn-light" onClick={() => setTheme('light')}>
        Set Light
      </button>
      <button data-testid="btn-dark" onClick={() => setTheme('dark')}>
        Set Dark
      </button>
      <button data-testid="btn-system" onClick={() => setTheme('system')}>
        Set System
      </button>
      <button data-testid="btn-toggle" onClick={() => toggleTheme()}>
        Toggle
      </button>
    </div>
  );
}

describe('ThemeProvider Component', () => {
  let mediaQueryListeners: ((e: any) => void)[] = [];
  let matchesDark = false;

  beforeEach(() => {
    mediaQueryListeners = [];
    matchesDark = false;
    document.documentElement.className = '';

    window.matchMedia = vi.fn().mockImplementation((query: string) => ({
      matches: matchesDark,
      media: query,
      onchange: null,
      addListener: vi.fn((fn) => mediaQueryListeners.push(fn)),
      removeListener: vi.fn(),
      addEventListener: vi.fn((_, fn) => mediaQueryListeners.push(fn)),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    }));
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  it('initializes with dark theme by default and adds dark class', () => {
    render(
      <ThemeProvider initialTheme="dark">
        <ThemeConsumer />
      </ThemeProvider>
    );

    expect(screen.getByTestId('theme').textContent).toBe('dark');
    expect(screen.getByTestId('resolvedTheme').textContent).toBe('dark');
    expect(document.documentElement.classList.contains('dark')).toBe(true);
  });

  it('initializes with light theme and removes dark class', () => {
    render(
      <ThemeProvider initialTheme="light">
        <ThemeConsumer />
      </ThemeProvider>
    );

    expect(screen.getByTestId('theme').textContent).toBe('light');
    expect(screen.getByTestId('resolvedTheme').textContent).toBe('light');
    expect(document.documentElement.classList.contains('dark')).toBe(false);
  });

  it('resolves system theme based on prefers-color-scheme media query', () => {
    matchesDark = true;

    render(
      <ThemeProvider initialTheme="system">
        <ThemeConsumer />
      </ThemeProvider>
    );

    expect(screen.getByTestId('theme').textContent).toBe('system');
    expect(screen.getByTestId('resolvedTheme').textContent).toBe('dark');
    expect(document.documentElement.classList.contains('dark')).toBe(true);
  });

  it('updates resolvedTheme dynamically when OS dark mode changes', () => {
    matchesDark = false;

    render(
      <ThemeProvider initialTheme="system">
        <ThemeConsumer />
      </ThemeProvider>
    );

    expect(screen.getByTestId('resolvedTheme').textContent).toBe('light');
    expect(document.documentElement.classList.contains('dark')).toBe(false);

    // Simulate OS switching to dark mode
    act(() => {
      mediaQueryListeners.forEach((listener) => listener({ matches: true }));
    });

    expect(screen.getByTestId('resolvedTheme').textContent).toBe('dark');
    expect(document.documentElement.classList.contains('dark')).toBe(true);
  });

  it('allows switching between themes and toggling', async () => {
    render(
      <ThemeProvider initialTheme="light">
        <ThemeConsumer />
      </ThemeProvider>
    );

    await act(async () => {
      screen.getByTestId('btn-toggle').click();
    });
    expect(screen.getByTestId('theme').textContent).toBe('dark');

    await act(async () => {
      screen.getByTestId('btn-toggle').click();
    });
    expect(screen.getByTestId('theme').textContent).toBe('system');

    await act(async () => {
      screen.getByTestId('btn-light').click();
    });
    expect(screen.getByTestId('theme').textContent).toBe('light');
  });

  it('restores dark class if externally removed while resolved theme is dark', async () => {
    matchesDark = true;
    render(
      <ThemeProvider initialTheme="system">
        <ThemeConsumer />
      </ThemeProvider>
    );

    expect(document.documentElement.classList.contains('dark')).toBe(true);

    // Simulate external DOM reconciliation stripping dark class
    await act(async () => {
      document.documentElement.classList.remove('dark');
      // Wait for MutationObserver callback microtask
      await new Promise((resolve) => setTimeout(resolve, 20));
    });

    expect(document.documentElement.classList.contains('dark')).toBe(true);
  });
});
