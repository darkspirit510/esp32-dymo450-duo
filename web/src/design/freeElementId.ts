/** The lowest `e<n>` that is not taken: the id a new or renewed Element gets. */
export function freeElementId(taken: ReadonlySet<string>): string {
  let next = 1;
  while (taken.has(`e${next}`)) {
    next++;
  }
  return `e${next}`;
}
