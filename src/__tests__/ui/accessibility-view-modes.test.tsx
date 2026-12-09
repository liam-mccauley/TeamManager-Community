import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { AccessibilityProvider, useAccessibility } from '@/components/theme/AccessibilityProvider';
import Header from '@/components/layout/Header';
import CommandPalette from '@/components/layout/CommandPalette';
import ProfileForm from '@/components/profile/ProfileForm';
import { api } from '@/lib/api';

vi.mock('@/lib/api', () => ({
  api: {
    get: vi.fn(),
    post: vi.fn(),
    patch: vi.fn().mockResolvedValue({ success: true }),
    delete: vi.fn(),
  },
}));

vi.mock('next/navigation', () => ({
  useRouter: () => ({
    push: vi.fn(),
    refresh: vi.fn(),
  }),
}));

vi.mock('next-auth/react', () => ({
  signOut: vi.fn(),
}));

function TestConsumer() {
  const {
    density,
    highContrast,
    dyslexicFont,
    reducedMotion,
    toggleDensity,
    toggleHighContrast,
    toggleDyslexicFont,
    toggleReducedMotion,
  } = useAccessibility();

  return (
    <div>
      <div data-testid="val-density">{density}</div>
      <div data-testid="val-contrast">{String(highContrast)}</div>
      <div data-testid="val-font">{String(dyslexicFont)}</div>
      <div data-testid="val-motion">{String(reducedMotion)}</div>
      <button data-testid="btn-density" onClick={toggleDensity}>Toggle Density</button>
      <button data-testid="btn-contrast" onClick={toggleHighContrast}>Toggle Contrast</button>
      <button data-testid="btn-font" onClick={toggleDyslexicFont}>Toggle Font</button>
      <button data-testid="btn-motion" onClick={toggleReducedMotion}>Toggle Motion</button>
    </div>
  );
}

describe('Display & Accessibility View Modes', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    document.documentElement.className = '';
    document.documentElement.removeAttribute('data-density');
    document.documentElement.removeAttribute('data-contrast');
    document.documentElement.removeAttribute('data-font');
    document.documentElement.removeAttribute('data-motion');
  });

  it('AccessibilityProvider manages states and sets root attributes and cookies', async () => {
    render(
      <AccessibilityProvider
        initialDensity="comfortable"
        initialHighContrast={false}
        initialDyslexicFont={false}
        initialReducedMotion={false}
      >
        <TestConsumer />
      </AccessibilityProvider>
    );

    expect(screen.getByTestId('val-density').textContent).toBe('comfortable');
    expect(screen.getByTestId('val-contrast').textContent).toBe('false');
    expect(screen.getByTestId('val-font').textContent).toBe('false');
    expect(screen.getByTestId('val-motion').textContent).toBe('false');

    expect(document.documentElement.getAttribute('data-density')).toBe('comfortable');
    expect(document.documentElement.getAttribute('data-contrast')).toBe('standard');
    expect(document.documentElement.getAttribute('data-font')).toBe('standard');
    expect(document.documentElement.getAttribute('data-motion')).toBe('standard');

    // Toggle Density
    fireEvent.click(screen.getByTestId('btn-density'));
    await waitFor(() => {
      expect(screen.getByTestId('val-density').textContent).toBe('compact');
      expect(document.documentElement.getAttribute('data-density')).toBe('compact');
      expect(api.patch).toHaveBeenCalledWith('/api/users/me', { densityMode: 'COMPACT' });
    });

    // Toggle Contrast
    fireEvent.click(screen.getByTestId('btn-contrast'));
    await waitFor(() => {
      expect(screen.getByTestId('val-contrast').textContent).toBe('true');
      expect(document.documentElement.getAttribute('data-contrast')).toBe('high');
      expect(api.patch).toHaveBeenCalledWith('/api/users/me', { highContrast: true });
    });

    // Toggle Dyslexic Font
    fireEvent.click(screen.getByTestId('btn-font'));
    await waitFor(() => {
      expect(screen.getByTestId('val-font').textContent).toBe('true');
      expect(document.documentElement.getAttribute('data-font')).toBe('dyslexic');
      expect(api.patch).toHaveBeenCalledWith('/api/users/me', { dyslexicFont: true });
    });

    // Toggle Reduced Motion
    fireEvent.click(screen.getByTestId('btn-motion'));
    await waitFor(() => {
      expect(screen.getByTestId('val-motion').textContent).toBe('true');
      expect(document.documentElement.getAttribute('data-motion')).toBe('reduced');
      expect(api.patch).toHaveBeenCalledWith('/api/users/me', { reducedMotion: true });
    });
  });

  it('Header includes accessibility quick dropdown with toggles', async () => {
    (api.get as any).mockResolvedValue({ notifications: [], unreadCount: 0 });

    render(
      <AccessibilityProvider>
        <Header userName="Liam" userEmail="liam@example.com" />
      </AccessibilityProvider>
    );

    const a11yBtn = screen.getByTestId('accessibility-menu-btn');
    expect(a11yBtn).toBeInTheDocument();

    // Open dropdown
    fireEvent.click(a11yBtn);

    expect(screen.getByText('Display & Accessibility')).toBeInTheDocument();
    expect(screen.getByText('Compact Density')).toBeInTheDocument();
    expect(screen.getByText('High Contrast (AAA)')).toBeInTheDocument();
    expect(screen.getByText('Dyslexia Font')).toBeInTheDocument();
    expect(screen.getByText('Reduced Motion')).toBeInTheDocument();

    // Click compact toggle
    const compactToggle = screen.getByTestId('header-compact-toggle');
    fireEvent.click(compactToggle);
    await waitFor(() => {
      expect(document.documentElement.getAttribute('data-density')).toBe('compact');
      expect(document.documentElement.classList.contains('compact')).toBe(true);
    });

    // Click high contrast toggle
    const contrastToggle = screen.getByTestId('header-contrast-toggle');
    fireEvent.click(contrastToggle);
    await waitFor(() => {
      expect(document.documentElement.getAttribute('data-contrast')).toBe('high');
      expect(document.documentElement.classList.contains('high-contrast')).toBe(true);
    });
  });

  it('CommandPalette contains quick actions for accessibility modes', () => {
    render(
      <AccessibilityProvider>
        <CommandPalette isOpen={true} onClose={vi.fn()} userRole="SUPER_ADMIN" />
      </AccessibilityProvider>
    );

    expect(screen.getByText('Toggle Compact / Comfortable Density')).toBeInTheDocument();
    expect(screen.getByText('Toggle High Contrast Mode (WCAG AAA)')).toBeInTheDocument();
    expect(screen.getByText('Toggle Dyslexia-Friendly Font')).toBeInTheDocument();
    expect(screen.getByText('Toggle Reduced Motion Mode')).toBeInTheDocument();

    // Trigger one action
    fireEvent.click(screen.getByText('Toggle Compact / Comfortable Density'));
    expect(document.documentElement.getAttribute('data-density')).toBe('compact');
  });

  it('ProfileForm renders information density and accessibility view mode cards', async () => {
    const mockUser = {
      id: 'user-1',
      name: 'Liam McCauley',
      email: 'liam@example.com',
      role: 'SUPER_ADMIN',
      companyName: 'Acme Corp',
      siteName: 'HQ',
      theme: 'dark',
      densityMode: 'COMFORTABLE',
      highContrast: false,
      dyslexicFont: false,
      reducedMotion: false,
    };

    render(
      <AccessibilityProvider initialDensity="comfortable">
        <ProfileForm initialUser={mockUser} />
      </AccessibilityProvider>
    );

    expect(screen.getByText('Information Density')).toBeInTheDocument();
    expect(screen.getByText('Comfortable (Default)')).toBeInTheDocument();
    expect(screen.getByText('Compact Mode')).toBeInTheDocument();

    expect(screen.getByText('Accessibility & Sensory Modes')).toBeInTheDocument();
    expect(screen.getByText('High Contrast (AAA)')).toBeInTheDocument();
    expect(screen.getByText('Dyslexia-Friendly Font')).toBeInTheDocument();
    expect(screen.getByText('Reduced Motion')).toBeInTheDocument();

    // Click Compact Mode card
    const compactCard = screen.getByTestId('density-compact-card');
    fireEvent.click(compactCard);
    await waitFor(() => {
      expect(document.documentElement.getAttribute('data-density')).toBe('compact');
      expect(api.patch).toHaveBeenCalledWith('/api/users/me', { densityMode: 'COMPACT' });
    });

    // Toggle High Contrast switch
    const contrastSwitch = screen.getByTestId('profile-contrast-toggle');
    fireEvent.click(contrastSwitch);
    await waitFor(() => {
      expect(document.documentElement.getAttribute('data-contrast')).toBe('high');
      expect(api.patch).toHaveBeenCalledWith('/api/users/me', { highContrast: true });
    });

    // Toggle Dyslexic Font switch
    const fontSwitch = screen.getByTestId('profile-font-toggle');
    fireEvent.click(fontSwitch);
    await waitFor(() => {
      expect(document.documentElement.getAttribute('data-font')).toBe('dyslexic');
      expect(api.patch).toHaveBeenCalledWith('/api/users/me', { dyslexicFont: true });
    });

    // Toggle Reduced Motion switch
    const motionSwitch = screen.getByTestId('profile-motion-toggle');
    fireEvent.click(motionSwitch);
    await waitFor(() => {
      expect(document.documentElement.getAttribute('data-motion')).toBe('reduced');
      expect(api.patch).toHaveBeenCalledWith('/api/users/me', { reducedMotion: true });
    });
  });
});
