/** An `{ "error": "<code>" }` reply. The UI translates `code`; it never shows it raw. */
export class ApiError extends Error {
  constructor(
    readonly code: string,
  ) {
    super(`API error ${code}`);
    this.name = 'ApiError';
  }
}
