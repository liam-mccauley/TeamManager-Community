export class ApiError extends Error {
  status: number;
  data: any;

  constructor(status: number, message: string, data?: any) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.data = data;
  }
}

async function handleResponse<T>(response: Response): Promise<T> {
  let data: any;
  try {
    data = await response.json();
  } catch (_err) {
    data = null;
  }

  if (!response.ok) {
    const errorMessage = data?.error || data?.message || response.statusText || 'An error occurred';
    throw new ApiError(response.status, errorMessage, data);
  }

  return data as T;
}

export const api = {
  async get<T = any>(url: string, options?: RequestInit): Promise<T> {
    const res = await fetch(url, {
      method: 'GET',
      headers: {
        'Content-Type': 'application/json',
        ...options?.headers,
      },
      ...options,
    });
    return handleResponse<T>(res);
  },

  async post<T = any>(url: string, body?: any, options?: RequestInit): Promise<T> {
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...options?.headers,
      },
      body: body ? JSON.stringify(body) : undefined,
      ...options,
    });
    return handleResponse<T>(res);
  },

  async put<T = any>(url: string, body?: any, options?: RequestInit): Promise<T> {
    const res = await fetch(url, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        ...options?.headers,
      },
      body: body ? JSON.stringify(body) : undefined,
      ...options,
    });
    return handleResponse<T>(res);
  },

  async patch<T = any>(url: string, body?: any, options?: RequestInit): Promise<T> {
    const res = await fetch(url, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        ...options?.headers,
      },
      body: body ? JSON.stringify(body) : undefined,
      ...options,
    });
    return handleResponse<T>(res);
  },

  async delete<T = any>(url: string, options?: RequestInit): Promise<T> {
    const res = await fetch(url, {
      method: 'DELETE',
      headers: {
        'Content-Type': 'application/json',
        ...options?.headers,
      },
      ...options,
    });
    return handleResponse<T>(res);
  },
};
