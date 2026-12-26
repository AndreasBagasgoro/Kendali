export interface LoginLimiter {
  check(key: string): boolean;
  fail(key: string): void;
  reset(key: string): void;
}

export function createLoginLimiter(options: {
  max: number;
  windowMs: number;
  now?: () => number;
}): LoginLimiter {
  const { max, windowMs, now = Date.now } = options;
  const attempts = new Map<string, { count: number; expiresAt: number }>();

  function active(key: string) {
    const entry = attempts.get(key);
    return entry && entry.expiresAt > now() ? entry : undefined;
  }

  function removeExpired() {
    for (const [key, entry] of attempts) {
      if (entry.expiresAt <= now()) attempts.delete(key);
    }
  }

  return {
    check: (key) => (active(key)?.count ?? 0) < max,
    fail(key) {
      const entry = active(key);
      if (entry) {
        entry.count += 1;
        return;
      }
      removeExpired();
      attempts.set(key, { count: 1, expiresAt: now() + windowMs });
    },
    reset(key) {
      attempts.delete(key);
    },
  };
}
