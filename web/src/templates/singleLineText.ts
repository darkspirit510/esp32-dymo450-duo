/** What a single-line Field keeps of `text`: each line break (`\r\n`, `\r` or `\n`) becomes one space. */
export function singleLineText(text: string): string {
  return text.replace(/\r\n|\r|\n/g, ' ');
}
