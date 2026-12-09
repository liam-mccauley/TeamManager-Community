import { describe, it, expect, vi, beforeEach } from 'vitest';
import { GET, PATCH } from '@/app/api/users/me/route';
import { db } from '@/lib/db';
import { getSessionUser } from '@/lib/auth-helpers';
import { NextRequest } from 'next/server';

vi.mock('@/lib/db', () => ({
  db: {
    user: {
      findUnique: vi.fn(),
      update: vi.fn(),
    },
    companyMember: {
      updateMany: vi.fn(),
    },
  },
}));

vi.mock('@/lib/auth-helpers', () => ({
  getSessionUser: vi.fn(),
}));

describe('/api/users/me display and accessibility route', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('GET returns user accessibility fields', async () => {
    (getSessionUser as any).mockResolvedValue({
      id: 'user-1',
      role: 'USER',
      companyId: 'comp-1',
      companyName: 'Acme',
      siteId: 'site-1',
    });

    (db.user.findUnique as any).mockResolvedValue({
      id: 'user-1',
      name: 'Liam',
      email: 'liam@example.com',
      theme: 'dark',
      densityMode: 'COMPACT',
      highContrast: true,
      dyslexicFont: true,
      reducedMotion: true,
      site: { id: 'site-1', name: 'Site Alpha' },
      company: { id: 'comp-1', name: 'Acme Corp' },
    });

    const res = await GET();
    const data = await res.json();

    expect(res.status).toBe(200);
    expect(data.densityMode).toBe('COMPACT');
    expect(data.highContrast).toBe(true);
    expect(data.dyslexicFont).toBe(true);
    expect(data.reducedMotion).toBe(true);
  });

  it('PATCH updates accessibility fields and sets cookies', async () => {
    (getSessionUser as any).mockResolvedValue({
      id: 'user-1',
      role: 'USER',
      companyId: 'comp-1',
      siteId: 'site-1',
    });

    (db.user.update as any).mockResolvedValue({
      id: 'user-1',
      name: 'Liam',
      email: 'liam@example.com',
      theme: 'dark',
      densityMode: 'COMPACT',
      highContrast: true,
      dyslexicFont: false,
      reducedMotion: true,
      site: { id: 'site-1', name: 'Site Alpha' },
      company: { id: 'comp-1', name: 'Acme Corp' },
    });

    const req = new NextRequest('http://localhost:3000/api/users/me', {
      method: 'PATCH',
      body: JSON.stringify({
        densityMode: 'compact',
        highContrast: true,
        dyslexicFont: false,
        reducedMotion: true,
      }),
    });

    const res = await PATCH(req);
    const data = await res.json();

    expect(res.status).toBe(200);
    expect(db.user.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'user-1' },
        data: expect.objectContaining({
          densityMode: 'COMPACT',
          highContrast: true,
          dyslexicFont: false,
          reducedMotion: true,
        }),
      })
    );

    expect(res.cookies.get('app_density')?.value).toBe('compact');
    expect(res.cookies.get('app_high_contrast')?.value).toBe('true');
    expect(res.cookies.get('app_dyslexic_font')?.value).toBe('false');
    expect(res.cookies.get('app_reduced_motion')?.value).toBe('true');
  });

  it('PATCH validates densityMode and rejects invalid values', async () => {
    (getSessionUser as any).mockResolvedValue({
      id: 'user-1',
      role: 'STAFF',
    });

    const req = new NextRequest('http://localhost:3000/api/users/me', {
      method: 'PATCH',
      body: JSON.stringify({
        densityMode: 'INVALID_DENSITY',
      }),
    });

    const res = await PATCH(req);
    const data = await res.json();

    expect(res.status).toBe(400);
    expect(data.error).toMatch(/Density mode must be/);
  });
});
