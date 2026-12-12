/**
 * A value as JSON on one line, spaced the way a reader writes it: `{ "path": "Cart.items[0]",
 * "after": "fuel-cell" }`. The consoles of the articles show a result this way when its lines
 * would otherwise run past the window.
 */
export function compactJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(compactJson).join(', ')}]`;
  if (value !== null && typeof value === 'object') {
    const fields = Object.entries(value).map(([key, field]) => `${JSON.stringify(key)}: ${compactJson(field)}`);
    return fields.length === 0 ? '{}' : `{ ${fields.join(', ')} }`;
  }
  return JSON.stringify(value) ?? 'undefined';
}
