/** Shared numeric and formatting helpers. */
export const hex = (value: number, width = 1): string =>
  (value >>> 0).toString(16).toUpperCase().padStart(width, '0');

export const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value));
