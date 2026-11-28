let counter = 0;
const session = Math.floor(Math.random() * 36 ** 4).toString(36).padStart(4, '0');

/** Opaque unique id. Ids are never parsed; only uniqueness inside a collection matters. */
export function newId(prefix: string): string {
  counter = (counter + 1) % 1_000_000;
  return `${prefix}-${session}${Date.now().toString(36).slice(-5)}${counter.toString(36)}`;
}
