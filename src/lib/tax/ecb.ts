/**
 * The European Central Bank publishes its daily euro reference rates as a small
 * XML document. It is the one number in this dataset with a genuinely official
 * machine-readable publication, so it is the feed the automated write path runs
 * on. Parsed here, judged by the gate in `updates`, like everything else.
 */

export const ECB_DAILY_URL = "https://www.ecb.europa.eu/stats/eurofxref/eurofxref-daily.xml";
export const ECB_SOURCE_NAME = "European Central Bank";

export interface EcbFeed {
  /** the day the ECB says these rates are for, not the day they were fetched */
  date: string;
  /** units of each currency per euro */
  rates: Record<string, number>;
}

const TIME = /\btime\s*=\s*['"](\d{4}-\d{2}-\d{2})['"]/;
const RATE = /\bcurrency\s*=\s*['"]([A-Z]{3})['"]\s+rate\s*=\s*['"]([^'"]+)['"]/g;

/** null for anything that is not the feed; a bad rate is dropped, never defaulted */
export function parseEcbRates(xml: string): EcbFeed | null {
  const time = TIME.exec(xml);
  if (!time) return null;

  const rates: Record<string, number> = {};
  for (const match of xml.matchAll(RATE)) {
    const rate = Number(match[2]);
    if (Number.isFinite(rate) && rate > 0) rates[match[1]] = rate;
  }

  return Object.keys(rates).length > 0 ? { date: time[1], rates } : null;
}
