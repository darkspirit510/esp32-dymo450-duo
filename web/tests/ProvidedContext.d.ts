// Values `vitest.config.ts` provides to tests through `inject`.
export {};

declare module 'vitest' {
  interface ProvidedContext {
    /** `UPDATE_GOLDENS=1`: write goldens and fixtures instead of comparing against them. */
    updateGoldens: boolean;
  }
}
