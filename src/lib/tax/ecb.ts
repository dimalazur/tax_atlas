
export const ECB_DAILY_URL = "https://www.ecb.europa.eu/stats/eurofxref/eurofxref-daily.xml";
export const ECB_SOURCE_NAME = "European Central Bank";

export interface EcbFeed {
  date: string;
  rates: Record<string, number>;
}

const TIME = /\btime\s*=\s*['"](\d{4}-\d{2}-\d{2})['"]/;
const RATE = /\bcurrency\s*=\s*['"]([A-Z]{3})['"]\s+rate\s*=\s*['"]([^'"]+)['"]/g;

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
