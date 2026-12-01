// @paralleldrive/cuid2 is ESM-only; this CJS project loads it via a single
// cached dynamic import rather than a static require(). The import starts on
// first use, so loading this module (in Jest) never leaves a rejected promise.
// It lives in its own file so tests can replace it.
let cuid2Module:
  | Promise<
      typeof import('@paralleldrive/cuid2', {
        with: { 'resolution-mode': 'import' },
      })
    >
  | undefined;

export const loadCuid2 = () => (cuid2Module ??= import('@paralleldrive/cuid2'));
