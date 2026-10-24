const frozen = new WeakSet<object>();
/** Some projections freeze their outer object before their children. */
export function deepFreeze<T>(value: T): T {
  if (value && typeof value === "object" && !frozen.has(value)) {
    frozen.add(value);
    Object.freeze(value);
    for (const inner of Object.values(value as Record<string, unknown>)) deepFreeze(inner);
  }
  return value;
}
