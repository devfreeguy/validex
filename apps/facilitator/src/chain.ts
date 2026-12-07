/**
 * Node calls with the two safety rules this service relies on: reads are
 * retried with backoff (the public node answers 502 at times), and a
 * transaction is sent at most once.
 */

export interface RetryOptions {
  attempts?: number;
  baseDelayMs?: number;
  sleep?: (ms: number) => Promise<void>;
  /** For a transaction just sent, which a lagging node may not know yet. */
  retryNotFound?: boolean;
}

const wait = (ms: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, ms));

/** The node's answer for a transaction hash it has never seen. */
export function isNotFound(error: unknown): boolean {
  const { code, message } = (error ?? {}) as {
    code?: unknown;
    message?: unknown;
  };
  return code === 'NOT_FOUND' || /not.?found/i.test(String(message ?? ''));
}

/** For read calls only. NOT_FOUND is normally an answer, so it is not retried. */
export async function withRetry<T>(
  read: () => Promise<T>,
  options: RetryOptions = {},
): Promise<T> {
  const { attempts = 4, baseDelayMs = 500, sleep = wait } = options;
  for (let attempt = 1; ; attempt += 1) {
    try {
      return await read();
    } catch (error) {
      const answered = !options.retryNotFound && isNotFound(error);
      if (attempt >= attempts || answered) throw error;
      await sleep(baseDelayMs * 2 ** (attempt - 1));
    }
  }
}

/**
 * Sends a transaction once and returns the hash the node gave it. `expected` is
 * the locally computed hash: one the node has already seen is a replay and is
 * refused. If the send fails, the transaction may still
 * have landed, so the node is asked about it; it is never sent a second time.
 */
export async function sendOnce(
  expected: string,
  send: () => Promise<string>,
  lookUp: () => Promise<unknown>,
  options: RetryOptions = {},
): Promise<string> {
  const isKnown = async (): Promise<boolean> => {
    try {
      await withRetry(lookUp, options);
      return true;
    } catch (error) {
      if (isNotFound(error)) return false;
      throw error;
    }
  };

  if (await isKnown()) {
    throw new Error('transaction_already_submitted');
  }
  try {
    return await send();
  } catch (error) {
    if (!(await isKnown().catch(() => false))) throw error;
    return expected;
  }
}
