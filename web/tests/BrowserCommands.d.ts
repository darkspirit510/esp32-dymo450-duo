// The custom Browser Mode commands from `repoFileCommands.ts`, as the browser calls them.
export {};

declare module 'vitest/browser' {
  interface BrowserCommands {
    /** The file's bytes as base64, or `null` when it doesn't exist. Path relative to the repo root. */
    readRepoFile: (path: string) => Promise<string | null>;
    writeRepoFile: (path: string, base64: string) => Promise<void>;
  }
}
