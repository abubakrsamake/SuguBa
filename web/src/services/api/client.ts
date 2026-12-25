const API_BASE =
  (import.meta as ImportMeta & { env?: Record<string, string> }).env
    ?.VITE_API_BASE_URL ?? 'http://localhost:3000/api/v1';

export class ApiError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

export async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers: {
      ...(options.body && !(typeof FormData !== 'undefined' && options.body instanceof FormData) ? { 'Content-Type': 'application/json' } : {}),
      ...options.headers,
    },
  });

  const responseText = await response.text();
  let data: unknown = null;
  if (responseText.trim()) {
    try {
      data = JSON.parse(responseText) as unknown;
    } catch {
      throw new ApiError('Le serveur a renvoyé une réponse JSON invalide.', response.status);
    }
  }

  if (!response.ok) {
    const payload = data && typeof data === 'object' ? data as { message?: unknown } : {};
    const message = Array.isArray(payload.message)
      ? payload.message.join(', ')
      : typeof payload.message === 'string' ? payload.message : 'La requête a échoué.';
    throw new ApiError(message, response.status);
  }
  return data as T;
}

export async function openPrivateFile(path: string, token: string): Promise<void> {
  const tab = window.open('about:blank', '_blank');
  const response = await fetch(`${API_BASE}${path}`, {
    headers: { Authorization: 'Bearer ' + token },
  });
  if (!response.ok) {
    tab?.close();
    throw new ApiError('Impossible de consulter la preuve de livraison.', response.status);
  }
  const url = URL.createObjectURL(await response.blob());
  if (tab) tab.location.href = url;
  else {
    const link = document.createElement('a');
    link.href = url;
    link.download = 'preuve-livraison';
    link.click();
  }
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
