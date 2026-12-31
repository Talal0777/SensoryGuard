/** Give up on a request after this long, so no button spins forever. */
export const REQUEST_TIMEOUT_MS = 20 * 1000;

/** fetch() that stops waiting for a reply after REQUEST_TIMEOUT_MS. */
export const fetchWithTimeout: typeof fetch = async (input, init) => {
  const controller = new AbortController();
  const stop = () => controller.abort();
  const timer = setTimeout(stop, REQUEST_TIMEOUT_MS);
  // Keep the caller's own way of cancelling the request.
  const signal = init?.signal;
  if (signal?.aborted) {
    stop();
  }
  signal?.addEventListener('abort', stop);
  try {
    return await fetch(input, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', stop);
  }
};

/** Whether a Supabase error means that no reply came back at all. */
export function isConnectionError(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) {
    return false;
  }
  const { name, status, message } = error as {
    name?: unknown;
    status?: unknown;
    message?: unknown;
  };
  return (
    (name === 'AuthRetryableFetchError' && !status) ||
    /network request failed|aborted|timed out/i.test(String(message ?? ''))
  );
}
