import { describe, it, expect, vi, beforeEach } from 'vitest';
import { api, ApiError } from '@/lib/api';

describe('api client helper', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('api.get calls fetch with GET method and returns JSON', async () => {
    const mockData = { id: 1, name: 'Test' };
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
      ok: true,
      json: async () => mockData,
    } as Response);

    const result = await api.get('/api/test');
    expect(globalThis.fetch).toHaveBeenCalledWith('/api/test', expect.objectContaining({
      method: 'GET',
      headers: expect.objectContaining({ 'Content-Type': 'application/json' }),
    }));
    expect(result).toEqual(mockData);
  });

  it('api.post sends JSON body with POST method', async () => {
    const mockResponse = { success: true };
    const bodyData = { title: 'New Task' };
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
      ok: true,
      json: async () => mockResponse,
    } as Response);

    const result = await api.post('/api/tasks', bodyData);
    expect(globalThis.fetch).toHaveBeenCalledWith('/api/tasks', expect.objectContaining({
      method: 'POST',
      body: JSON.stringify(bodyData),
      headers: expect.objectContaining({ 'Content-Type': 'application/json' }),
    }));
    expect(result).toEqual(mockResponse);
  });

  it('api.patch sends JSON body with PATCH method', async () => {
    const mockResponse = { updated: true };
    const bodyData = { status: 'COMPLETE' };
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
      ok: true,
      json: async () => mockResponse,
    } as Response);

    const result = await api.patch('/api/tasks/1', bodyData);
    expect(globalThis.fetch).toHaveBeenCalledWith('/api/tasks/1', expect.objectContaining({
      method: 'PATCH',
      body: JSON.stringify(bodyData),
      headers: expect.objectContaining({ 'Content-Type': 'application/json' }),
    }));
    expect(result).toEqual(mockResponse);
  });

  it('api.delete sends DELETE method', async () => {
    const mockResponse = { deleted: true };
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
      ok: true,
      json: async () => mockResponse,
    } as Response);

    const result = await api.delete('/api/tasks/1');
    expect(globalThis.fetch).toHaveBeenCalledWith('/api/tasks/1', expect.objectContaining({
      method: 'DELETE',
    }));
    expect(result).toEqual(mockResponse);
  });

  it('throws ApiError when response is not ok', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
      ok: false,
      status: 403,
      statusText: 'Forbidden',
      json: async () => ({ error: 'Unauthorised access' }),
    } as Response);

    await expect(api.get('/api/admin')).rejects.toThrow(ApiError);
  });
});
