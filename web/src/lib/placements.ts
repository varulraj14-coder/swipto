// Reserved sort positions keep existing API clients and database compatible.
export const placements = [
  [900001, 'Left card'],
  [900002, 'Centre card'],
  [900003, 'Right card'],
  [900004, 'Mid-page promotion'],
] as const;
export function placement(order: number) {
  return placements.find(([value]) => value === order)?.[1] || 'Main carousel';
}
export function destination(link?: string | null) {
  const value = link?.trim() || '';
  return /^\/(?![\/\\])[^\s\\]*$/.test(value) ||
    /^https:\/\/[^\s\\]+$/i.test(value)
    ? value
    : '/category/all';
}
