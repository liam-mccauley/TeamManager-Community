import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import ProfileForm from '@/components/profile/ProfileForm';
import { ThemeProvider } from '@/components/theme/ThemeProvider';

vi.mock('@/lib/api', () => ({
  api: {
    patch: vi.fn().mockResolvedValue({ success: true }),
    get: vi.fn().mockResolvedValue({}),
  },
}));

vi.mock('next/navigation', () => ({
  useRouter: () => ({
    refresh: vi.fn(),
  }),
}));

describe('ProfileForm UI Component', () => {
  const testUser = {
    id: 'user-1',
    name: 'Liam McCauley',
    email: 'liam@example.com',
    role: 'COMPANY_ADMIN',
    companyName: 'Acme Logistics',
    siteName: 'Main Hub',
    theme: 'dark',
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders profile details and pre-fills input values', () => {
    render(
      <ThemeProvider initialTheme="dark">
        <ProfileForm initialUser={testUser} />
      </ThemeProvider>
    );

    expect(screen.getByDisplayValue('Liam McCauley')).toBeInTheDocument();
    expect(screen.getByDisplayValue('liam@example.com')).toBeInTheDocument();
    expect(screen.getAllByText('COMPANY ADMIN').length).toBeGreaterThan(0);
    expect(screen.getByText('Acme Logistics')).toBeInTheDocument();
    expect(screen.getByText('Main Hub')).toBeInTheDocument();
    expect(screen.getByText('Light Mode')).toBeInTheDocument();
    expect(screen.getByText('Dark Mode')).toBeInTheDocument();
    expect(screen.getByText('System Default')).toBeInTheDocument();
  });

  it('submits updated display name via PATCH', async () => {
    const { api } = await import('@/lib/api');

    render(
      <ThemeProvider initialTheme="dark">
        <ProfileForm initialUser={testUser} />
      </ThemeProvider>
    );

    const nameInput = screen.getByLabelText(/display name/i);
    fireEvent.change(nameInput, { target: { value: 'Liam Super Manager' } });

    const saveButton = screen.getByRole('button', { name: /save display name/i });
    fireEvent.click(saveButton);

    await waitFor(() => {
      expect(api.patch).toHaveBeenCalledWith('/api/users/me', { name: 'Liam Super Manager' });
      expect(screen.getByText(/display name updated successfully/i)).toBeInTheDocument();
    });
  });

  it('switches theme when clicking theme option card', async () => {
    const { api } = await import('@/lib/api');

    render(
      <ThemeProvider initialTheme="dark">
        <ProfileForm initialUser={testUser} />
      </ThemeProvider>
    );

    const lightModeCard = screen.getByText('Light Mode');
    fireEvent.click(lightModeCard);

    const saveThemeButton = screen.getByRole('button', { name: /save theme preference/i });
    fireEvent.click(saveThemeButton);

    await waitFor(() => {
      expect(api.patch).toHaveBeenCalledWith('/api/users/me', { theme: 'light' });
      expect(screen.getByText(/theme preference saved as light mode/i)).toBeInTheDocument();
    });
  });

  it('switches to system default theme when clicking System Default card', async () => {
    const { api } = await import('@/lib/api');

    render(
      <ThemeProvider initialTheme="dark">
        <ProfileForm initialUser={testUser} />
      </ThemeProvider>
    );

    const systemModeCard = screen.getByText('System Default');
    fireEvent.click(systemModeCard);

    const saveThemeButton = screen.getByRole('button', { name: /save theme preference/i });
    fireEvent.click(saveThemeButton);

    await waitFor(() => {
      expect(api.patch).toHaveBeenCalledWith('/api/users/me', { theme: 'system' });
      expect(screen.getByText(/theme preference saved as system default/i)).toBeInTheDocument();
    });
  });

  it('opens ConfirmDialog when clicking Revoke & Rotate and rotates token on confirmation', async () => {
    const { api } = await import('@/lib/api');
    (api.post as any) = vi.fn().mockResolvedValue({
      token: 'new-token-123',
      feedUrl: 'https://example.com/calendar.ics',
    });

    render(
      <ThemeProvider initialTheme="dark">
        <ProfileForm initialUser={testUser} />
      </ThemeProvider>
    );

    const revokeButton = screen.getByRole('button', { name: /revoke & rotate/i });
    await waitFor(() => {
      expect(revokeButton).not.toBeDisabled();
    });
    fireEvent.click(revokeButton);

    // Confirm dialog should appear
    expect(screen.getByText(/revoke & regenerate calendar token\?/i)).toBeInTheDocument();
    expect(
      screen.getByText(/any existing calendar subscriptions.*will stop updating/i)
    ).toBeInTheDocument();

    // Confirming in the dialog triggers API
    const confirmButtons = screen.getAllByRole('button', { name: /revoke & rotate/i });
    const confirmButton = confirmButtons[confirmButtons.length - 1];
    fireEvent.click(confirmButton);

    await waitFor(() => {
      expect(api.post).toHaveBeenCalledWith('/api/users/me/calendar-token', {});
      expect(screen.getByText(/calendar feed token successfully regenerated/i)).toBeInTheDocument();
    });
  });
});
