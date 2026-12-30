import { ApiError, apiRequest } from './client';

// jsdom has no Response, so this is a small one with only what apiRequest reads
function reply(status: number, body?: unknown) {
  return {
    status,
    ok: status >= 200 && status < 300,
    json: () => (body === undefined ? Promise.reject(new SyntaxError('not json')) : Promise.resolve(body)),
  };
}

describe('apiRequest', () => {
  const fetchMock = jest.fn();

  beforeEach(() => {
    fetchMock.mockReset();
    globalThis.fetch = fetchMock;
  });

  it('sends json with the login cookie and gives back the data', async () => {
    fetchMock.mockResolvedValue(reply(200, { note: { id: 1 } }));

    await expect(apiRequest('/notes', 'POST', { title: 'a' })).resolves.toEqual({ note: { id: 1 } });
    expect(fetchMock).toHaveBeenCalledWith('/api/notes', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: 'a' }),
    });
  });

  it('gives back nothing for a 204', async () => {
    fetchMock.mockResolvedValue(reply(204));
    await expect(apiRequest('/notes/1', 'DELETE')).resolves.toBeUndefined();
  });

  it('uses the message the backend sent', async () => {
    fetchMock.mockResolvedValue(reply(400, { message: 'Title is required' }));
    await expect(apiRequest('/notes', 'POST', {})).rejects.toMatchObject({ message: 'Title is required', status: 400 });
  });

  it('fails when a successful answer is not json', async () => {
    fetchMock.mockResolvedValue(reply(200));
    await expect(apiRequest('/auth/me')).rejects.toMatchObject({ status: 200, message: expect.stringMatching(/could not be read/) });
  });

  it("says the server can't be reached when the request fails", async () => {
    fetchMock.mockRejectedValue(new TypeError('Failed to fetch'));
    const err = await apiRequest('/auth/me').catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect((err as ApiError).status).toBe(0);
    expect((err as ApiError).message).toMatch(/Can't reach the server/);
  });

  it('treats a 5xx without a message as the server being down', async () => {
    fetchMock.mockResolvedValue(reply(502));
    await expect(apiRequest('/notes')).rejects.toThrow(/Can't reach the server/);
  });
});
