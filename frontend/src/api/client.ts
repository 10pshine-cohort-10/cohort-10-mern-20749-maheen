// an error from the api, with the message the backend sent so it can be shown to the user
export class ApiError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

interface ErrorBody {
  message?: string;
}

// every request to the backend goes through here. credentials: 'include' sends the login cookie
export async function apiRequest<T>(path: string, method: string = 'GET', body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api${path}`, {
      method,
      credentials: 'include',
      headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError("Can't reach the server. Check your connection and try again.", 0);
  }

  // 204 means success with nothing to read
  if (res.status === 204) {
    return undefined as T;
  }

  let data: unknown = null;
  try {
    data = await res.json();
  } catch {
    // not json, for example when the backend isn't running and the dev server answers instead
  }

  if (!res.ok) {
    const message = (data as ErrorBody | null)?.message ?? 'Something went wrong. Please try again.';
    throw new ApiError(message, res.status);
  }
  return data as T;
}
