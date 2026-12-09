import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import LoginPage from '../../app/login/page';
import UnauthorisedPage from '../../app/unauthorised/page';
import { signIn } from 'next-auth/react';

// Mock next-auth/react
vi.mock('next-auth/react', () => ({
  signIn: vi.fn(),
}));

// Mock next/navigation
vi.mock('next/navigation', () => ({
  useRouter: () => ({
    push: vi.fn(),
  }),
  useSearchParams: () => ({
    get: vi.fn().mockReturnValue(null),
  }),
}));

describe('Login & Unauthorised Pages', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('LoginPage', () => {
    it('renders all SSO sign in buttons (Google, Microsoft, GitHub)', () => {
      render(<LoginPage />);
      expect(screen.getByRole('button', { name: /sign in with google/i })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /sign in with microsoft/i })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /sign in with github/i })).toBeInTheDocument();
    });

    it('triggers signIn with "google" when clicking Google button', () => {
      render(<LoginPage />);
      const button = screen.getByRole('button', { name: /sign in with google/i });
      fireEvent.click(button);
      expect(signIn).toHaveBeenCalledWith('google', { redirectTo: '/dashboard' });
    });

    it('triggers signIn with "microsoft-entra-id" when clicking Microsoft button', () => {
      render(<LoginPage />);
      const button = screen.getByRole('button', { name: /sign in with microsoft/i });
      fireEvent.click(button);
      expect(signIn).toHaveBeenCalledWith('microsoft-entra-id', { redirectTo: '/dashboard' });
    });

    it('triggers signIn with "github" when clicking GitHub button', () => {
      render(<LoginPage />);
      const button = screen.getByRole('button', { name: /sign in with github/i });
      fireEvent.click(button);
      expect(signIn).toHaveBeenCalledWith('github', { redirectTo: '/dashboard' });
    });
  });

  describe('UnauthorisedPage', () => {
    it('renders access denied message and contact instructions', () => {
      render(<UnauthorisedPage />);
      expect(screen.getByText(/access denied/i)).toBeInTheDocument();
      expect(screen.getByText(/explicitly authorised/i)).toBeInTheDocument();
    });
  });
});
