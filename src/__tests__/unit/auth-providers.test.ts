import { describe, it, expect } from 'vitest';
import { authConfig } from '../../lib/auth.config';

describe('Auth Providers Configuration', () => {
  it('registers Google, Microsoft Entra ID, and GitHub providers', () => {
    expect(authConfig.providers).toBeDefined();
    expect(Array.isArray(authConfig.providers)).toBe(true);

    const providerIds = (authConfig.providers as any[]).map((p) => (typeof p === 'function' ? p().id : p.id));

    expect(providerIds).toContain('google');
    expect(providerIds).toContain('microsoft-entra-id');
    expect(providerIds).toContain('github');
  });

  it('configures custom sign-in and error pages', () => {
    expect(authConfig.pages?.signIn).toBe('/login');
    expect(authConfig.pages?.error).toBe('/unauthorised');
  });
});
