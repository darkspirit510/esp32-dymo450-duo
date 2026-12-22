/** Where a Field was seeded from: a Template id and the Field's key in it, both stable slugs. */
export interface FieldRef {
  readonly template: string;
  readonly key: string;
}
