export interface FormatNumberOptions {
  /** Exactly this many decimals; default 0, so the number is rounded to a whole one. */
  decimals?: number;
  /** At most this many decimals, trailing zeros dropped; wins over `decimals`. */
  maxDecimals?: number;
}

const formats = new Map<string, Intl.NumberFormat>();

function formatOf(min: number, max: number): Intl.NumberFormat {
  const key = `${min}:${max}`;
  let format = formats.get(key);
  if (!format) {
    // Western digits (0-9) in every language, Arabic included; no thousands separator, so readings copy as typed;
    // a reading that rounds to zero shows "0", not "-0".
    format = new Intl.NumberFormat('en-US', {
      numberingSystem: 'latn',
      useGrouping: false,
      signDisplay: 'negative',
      minimumFractionDigits: min,
      maximumFractionDigits: max,
    });
    formats.set(key, format);
  }
  return format;
}

/** A number as shown on a page. */
export function formatNumber(value: number, options: FormatNumberOptions = {}): string {
  if (options.maxDecimals !== undefined) return formatOf(0, options.maxDecimals).format(value);
  const decimals = options.decimals ?? 0;
  return formatOf(decimals, decimals).format(value);
}

/** A share from 0 to 1 as a whole percent, such as "42%". */
export function formatPercent(fraction: number): string {
  return `${formatNumber(fraction * 100)}%`;
}
