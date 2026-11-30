const keys = new WeakMap<object, string>();
let next = 0;

export function objectKey({ object }: { object: object }): string {
  const known = keys.get(object);
  if (known !== undefined) return known;
  next += 1;
  const key = String(next);
  keys.set(object, key);
  return key;
}
