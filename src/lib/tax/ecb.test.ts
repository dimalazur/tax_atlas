import { describe, expect, it } from "vitest";
import { parseEcbRates } from "./ecb";
import { MAX_RATE_DRIFT, reviewRateUpdate } from "./updates";

// A captured response, trimmed to the currencies this site tracks. The feed is
// the one automated producer in the system, so what it hands the gate has to be
// exactly what the ECB published — or nothing at all.
const SAMPLE = `<?xml version="1.0" encoding="UTF-8"?>
<gesmes:Envelope xmlns:gesmes="http://www.gesmes.org/xml/2002-08-01" xmlns="http://www.ecb.int/vocabulary/2002-08-01/eurofxref">
  <gesmes:subject>Reference rates</gesmes:subject>
  <gesmes:Sender><gesmes:name>European Central Bank</gesmes:name></gesmes:Sender>
  <Cube>
    <Cube time='2026-08-17'>
      <Cube currency='USD' rate='1.0921'/>
      <Cube currency='SEK' rate='11.4125'/>
      <Cube currency='DKK' rate='7.4608'/>
      <Cube currency='PLN' rate='4.2385'/>
      <Cube currency='CZK' rate='24.845'/>
      <Cube currency='RON' rate='4.9772'/>
    </Cube>
  </Cube>
</gesmes:Envelope>`;

describe("the ECB feed", () => {
  it("reads the published rates and the day they are for", () => {
    const feed = parseEcbRates(SAMPLE)!;
    expect(feed.date).toBe("2026-08-17");
    expect(feed.rates.PLN).toBe(4.2385);
    expect(feed.rates.CZK).toBe(24.845);
    expect(Object.keys(feed.rates)).toHaveLength(6);
  });

  it("does not invent a rate for the euro itself", () => {
    expect(parseEcbRates(SAMPLE)!.rates.EUR).toBeUndefined();
  });

  it("drops a rate it cannot read rather than defaulting it", () => {
    const damaged = SAMPLE.replace("rate='4.2385'", "rate='N/A'");
    const feed = parseEcbRates(damaged)!;
    expect(feed.rates.PLN).toBeUndefined();
    expect(feed.rates.CZK).toBe(24.845);
  });

  it("yields nothing for a payload that is not the feed", () => {
    expect(parseEcbRates("<html><body>503 Service Unavailable</body></html>")).toBeNull();
    expect(parseEcbRates("")).toBeNull();
  });

  it("yields nothing for a feed with a date but no rates", () => {
    expect(parseEcbRates("<Cube time='2026-08-17'></Cube>")).toBeNull();
  });
});

describe("the exchange-rate guardrail", () => {
  const current = { quote: "PLN", rate: 4.26 };

  it("accepts an ordinary day's move", () => {
    expect(reviewRateUpdate(current, 4.2385).decision).toBe("apply");
  });

  it("refuses a move no currency makes overnight", () => {
    const verdict = reviewRateUpdate(current, 4.26 * (1 + MAX_RATE_DRIFT) + 0.01);
    expect(verdict.decision).toBe("refuse");
    expect(verdict.reason).toContain("PLN");
  });

  it("refuses a rate that is not a positive number", () => {
    expect(reviewRateUpdate(current, 0).decision).toBe("refuse");
    expect(reviewRateUpdate(current, -4.26).decision).toBe("refuse");
    expect(reviewRateUpdate(current, Number.NaN).decision).toBe("refuse");
  });
});
