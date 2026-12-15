// case-convert.ts
type PlainObject = Record<string, unknown>;

function isPlainObject(value: unknown): value is PlainObject {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return false;
  }
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

export function snakeToCamelKey(key: string): string {
  return key.replace(/_([a-zA-Z0-9])/g, (_, char: string) => char.toUpperCase());
}

export function keysToCamelCase<T = unknown>(input: T): T {
  if (Array.isArray(input)) {
    return input.map((item) => keysToCamelCase(item)) as T;
  }

  if (isPlainObject(input)) {
    const result: PlainObject = {};
    for (const [key, value] of Object.entries(input)) {
      result[snakeToCamelKey(key)] = keysToCamelCase(value);
    }
    return result as T;
  }

  return input;
}
