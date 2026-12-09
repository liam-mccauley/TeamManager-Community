import { describe, it, expect, vi, beforeEach } from 'vitest';
import { GET, PUT } from '@/app/api/super-admin/whats-new/route';
import { NextRequest } from 'next/server';

const mockGetSessionUser = vi.fn();
vi.mock('@/lib/auth-helpers', () => ({
  getSessionUser: () => mockGetSessionUser(),
}));

const mockPlatformSetting = {
  findUnique: vi.fn(),
  upsert: vi.fn(),
};

vi.mock('@/lib/db', () => ({
  db: {
    platformSetting: {
      findUnique: (...args: any[]) => mockPlatformSetting.findUnique(...args),
      upsert: (...args: any[]) => mockPlatformSetting.upsert(...args),
    },
  },
}));

describe('Super Admin Whats New API (/api/super-admin/whats-new)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('GET', () => {
    it('returns 401 if user is not authenticated', async () => {
      mockGetSessionUser.mockResolvedValue(null);
      const res = await GET(new NextRequest('http://localhost:3000/api/super-admin/whats-new'));
      expect(res.status).toBe(401);
    });

    it('returns default config when no DB record exists', async () => {
      mockGetSessionUser.mockResolvedValue({ id: 'user-1', role: 'STAFF', companyId: 'c1' });
      mockPlatformSetting.findUnique.mockResolvedValue(null);

      const res = await GET(new NextRequest('http://localhost:3000/api/super-admin/whats-new'));
      expect(res.status).toBe(200);
      const json = await res.json();
      expect(json.version).toBe('v1.4');
      expect(json.items).toHaveLength(4);
    });

    it('returns parsed config from DB', async () => {
      mockGetSessionUser.mockResolvedValue({ id: 'user-1', role: 'MANAGER', companyId: 'c1' });
      mockPlatformSetting.findUnique.mockResolvedValue({
        key: 'whats_new',
        value: JSON.stringify({
          version: 'v2.0',
          date: 'Nov 2026',
          isEnabled: true,
          items: [
            { id: '1', type: 'feature', title: 'New Feature', description: 'Desc' },
          ],
        }),
      });

      const res = await GET(new NextRequest('http://localhost:3000/api/super-admin/whats-new'));
      expect(res.status).toBe(200);
      const json = await res.json();
      expect(json.version).toBe('v2.0');
      expect(json.items[0].title).toBe('New Feature');
    });
  });

  describe('PUT', () => {
    it('returns 403 Forbidden for non-SUPER_ADMIN users', async () => {
      mockGetSessionUser.mockResolvedValue({ id: 'user-1', role: 'COMPANY_ADMIN', companyId: 'c1' });
      const req = new NextRequest('http://localhost:3000/api/super-admin/whats-new', {
        method: 'PUT',
        body: JSON.stringify({ version: 'v1.5' }),
      });

      const res = await PUT(req);
      expect(res.status).toBe(403);
    });

    it('returns 400 Bad Request if payload validation fails', async () => {
      mockGetSessionUser.mockResolvedValue({ id: 'super-1', role: 'SUPER_ADMIN', companyId: 'c1' });
      const req = new NextRequest('http://localhost:3000/api/super-admin/whats-new', {
        method: 'PUT',
        body: JSON.stringify({ version: '', date: '' }),
      });

      const res = await PUT(req);
      expect(res.status).toBe(400);
      const json = await res.json();
      expect(json.error).toBeDefined();
    });

    it('successfully upserts config into database for SUPER_ADMIN', async () => {
      mockGetSessionUser.mockResolvedValue({ id: 'super-1', role: 'SUPER_ADMIN', companyId: 'c1' });
      mockPlatformSetting.upsert.mockResolvedValue({
        key: 'whats_new',
        value: 'mock-serialized-string',
      });

      const validPayload = {
        version: 'v1.5',
        date: 'November 2026',
        isEnabled: true,
        items: [
          {
            id: '1',
            type: 'improvement',
            title: 'Refactored Workload',
            description: 'Much faster now',
          },
          {
            id: '2',
            type: 'fix',
            title: 'Fixed Rollover',
            description: 'Preserves hours',
          },
          {
            id: '3',
            type: 'feature',
            title: 'New Dashboard Widget',
            description: 'Shows live updates',
          },
          {
            id: '4',
            type: 'improvement',
            title: 'Cleaner UI',
            description: 'Modern styling',
          },
        ],
      };

      const req = new NextRequest('http://localhost:3000/api/super-admin/whats-new', {
        method: 'PUT',
        body: JSON.stringify(validPayload),
      });

      const res = await PUT(req);
      expect(res.status).toBe(200);

      expect(mockPlatformSetting.upsert).toHaveBeenCalledWith({
        where: { key: 'whats_new' },
        create: {
          key: 'whats_new',
          value: expect.any(String),
        },
        update: {
          value: expect.any(String),
        },
      });

      const json = await res.json();
      expect(json.version).toBe('v1.5');
    });
  });
});
