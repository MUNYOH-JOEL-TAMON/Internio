import type { ApiErrorResponse, ApiSuccessResponse } from '@internio/shared';

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL ?? '/api/v1';

let inMemoryAccessToken: string | null = null;
let inMemoryActiveCompanyId: string | null = null;
let refreshHandler: (() => Promise<string | null>) | null = null;

export function setApiAccessToken(token: string | null): void {
  inMemoryAccessToken = token;
}

export function setApiActiveCompanyId(companyId: string | null): void {
  inMemoryActiveCompanyId = companyId;
}

export function setApiRefreshHandler(handler: (() => Promise<string | null>) | null): void {
  refreshHandler = handler;
}

export class ApiClientError extends Error {
  public readonly status: number;
  public readonly code: string;

  constructor(message: string, status: number, code: string) {
    super(message);
    this.name = 'ApiClientError';
    this.status = status;
    this.code = code;
  }
}

async function executeFetch<T>(
  path: string,
  init: RequestInit | undefined,
  tokenOverride?: string | null,
): Promise<{ response: Response; body: ApiSuccessResponse<T> | ApiErrorResponse }> {
  const token = tokenOverride !== undefined ? tokenOverride : inMemoryAccessToken;
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((init?.headers as Record<string, string> | undefined) ?? {}),
  };

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  if (inMemoryActiveCompanyId) {
    headers['X-Company-Id'] = inMemoryActiveCompanyId;
  }

  const response = await fetch(`${API_BASE_URL}${path}`, {
    credentials: 'include',
    ...init,
    headers,
  });

  const body = (await response.json()) as ApiSuccessResponse<T> | ApiErrorResponse;
  return { response, body };
}

export async function apiFetch<T>(
  path: string,
  init?: RequestInit,
): Promise<ApiSuccessResponse<T>> {
  let { response, body } = await executeFetch<T>(path, init);

  if (
    response.status === 401 &&
    refreshHandler &&
    !path.startsWith('/auth/login') &&
    !path.startsWith('/auth/refresh')
  ) {
    const newToken = await refreshHandler();
    if (newToken) {
      ({ response, body } = await executeFetch<T>(path, init, newToken));
    }
  }

  if (!response.ok || !body.success) {
    const err = body as ApiErrorResponse;
    throw new ApiClientError(
      err.message || 'Request failed',
      response.status,
      err.code || 'INTERNAL_ERROR',
    );
  }

  return body;
}

export async function apiDownloadBlob(path: string, fallbackFilename: string): Promise<void> {
  const buildHeaders = (tokenOverride?: string | null) => {
    const token = tokenOverride !== undefined ? tokenOverride : inMemoryAccessToken;
    const headers: Record<string, string> = {};
    if (token) headers.Authorization = `Bearer ${token}`;
    if (inMemoryActiveCompanyId) headers['X-Company-Id'] = inMemoryActiveCompanyId;
    return headers;
  };

  let response = await fetch(`${API_BASE_URL}${path}`, {
    credentials: 'include',
    headers: buildHeaders(),
  });

  if (response.status === 401 && refreshHandler) {
    const newToken = await refreshHandler();
    if (newToken) {
      response = await fetch(`${API_BASE_URL}${path}`, {
        credentials: 'include',
        headers: buildHeaders(newToken),
      });
    }
  }

  if (!response.ok) {
    throw new ApiClientError('Export download failed', response.status, 'INTERNAL_ERROR');
  }

  const blob = await response.blob();
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fallbackFilename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
