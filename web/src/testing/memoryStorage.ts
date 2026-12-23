/** A localStorage stand-in, optionally holding `items` already. */
export function memoryStorage(initial: Readonly<Record<string, string>> = {}): () => Storage {
  const items = new Map<string, string>(Object.entries(initial));
  const storage = {
    getItem: (key: string) => items.get(key) ?? null,
    setItem: (key: string, value: string) => {
      items.set(key, value);
    },
    removeItem: (key: string) => {
      items.delete(key);
    },
    clear: () => items.clear(),
    key: () => null,
    get length() {
      return items.size;
    },
  } satisfies Storage;
  return () => storage;
}
