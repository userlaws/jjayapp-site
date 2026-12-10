// Shared by the homepage band, /numbers and their in-page refresh script.

/** 151 → "150+", 29232 → "29,230+"; under 100 stays exact. */
export const roundedPlus = (n: number) =>
  n < 100 ? n.toLocaleString('en-US') : `${(Math.floor(n / 10) * 10).toLocaleString('en-US')}+`;

export const exact = (n: number) => n.toLocaleString('en-US');

export const monthLabel = (ym: string) => {
  const [y, m] = ym.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString('en-US', { month: 'short', timeZone: 'UTC' });
};
