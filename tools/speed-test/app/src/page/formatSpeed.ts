import { formatNumber } from '../shared/formatNumber';

/** Mbps with one decimal under 100 and none from 100 up. */
export function formatMbps(value: number): string {
  return formatNumber(value, { decimals: value >= 100 ? 0 : 1 });
}

/** Whole milliseconds. */
export function formatMs(value: number): string {
  return formatNumber(value);
}

/** A percent figure with one decimal. */
export function formatPercentFigure(value: number): string {
  return formatNumber(value, { decimals: 1 });
}
