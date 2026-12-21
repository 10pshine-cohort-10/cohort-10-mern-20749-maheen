// an error from the api, with the message the backend sent so it can be shown to the user
export class ApiError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

const UNREACHABLE = "Can't reach the server. Check your connection and try again.";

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
    throw new ApiError(UNREACHABLE, 0);
  }

  // 204 means success with nothing to read
  if (res.status === 204) {
    return undefined as T;
  }

  let data: unknown = null;
  let readable = true;
  try {
    data = await res.json();
  } catch {
    // not json, for example when the backend isn't running and the dev server answers instead
    readable = false;
  }

  if (!res.ok) {
    // a 5xx with no message from our backend usually means the backend itself isn't answering
    const fallback = res.status >= 500 ? UNREACHABLE : 'Something went wrong. Please try again.';
    const message = (data as ErrorBody | null)?.message ?? fallback;
    throw new ApiError(message, res.status);
  }
  // a success we can't read is no use to the caller, so it counts as an error too
  if (!readable) throw new ApiError('The server sent an answer that could not be read. Please try again.', res.status);
  return data as T;
}
