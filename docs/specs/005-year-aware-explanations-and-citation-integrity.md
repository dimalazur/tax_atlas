# Spec 005: Year-Aware Explanations & Citation Integrity

Status: ready-for-agent
Date: 2026-09-01
Builds on: [Spec 004 — Coverage Completion & Data Vintage](004-coverage-completion-and-data-vintage.md)

## Problem Statement

Spec 004 closed the ledger: 31 countries, 132 rules, all verified, both years checked against primary sources. But the pass that verified the numbers exposed two ways the layers *around* the numbers have not kept up with a dataset that now speaks for two tax years:

- **The mechanism prose is year-blind.** Each country's "How it works" text is a fixed set of strings shared by every year the country has. Where 2024's law actually worked differently, the prose describes a year the reader is not looking at. The sharpest case is Italy: the 2024 page correctly computes the esonero contributivo — a payroll relief worth up to ~€1,900 that the step-by-step and the parameters panel both now show — while the prose beside them describes only 2025's tax-side credits and never mentions the relief at all. The engine got smarter than its own explanation.
- **Some countersignatures point at documents that do not say what the row claims.** The countersign suite's promise is that each row is "a claim about the world" a reader can check by following the link. Verification found two rows where that promise fails for Italy's employee IVS rate: the 2025 row cites an INPS circolare attachment that turns out to be the agricultural PC/CF table, not the FPLD table that publishes the 23.81/9.19 split; the 2024 sibling cites the bare INPS homepage, which publishes nothing at all. The rate is right in both years — but a reader who follows either link concludes the opposite of what the suite exists to let them conclude. Nothing in the suite prevents a bare-homepage URL, so nothing says these are the only two.

Both defects damage the same asset — the reader's ability to check us — which spec 002 made the product's central promise.

## Solution

Two increments, each shippable independently:

1. **Year-aware explanations** — the mechanism prose becomes a function of the rule's parameters, exactly as the bracket table and the parameters panel already are, so each year's page describes that year's law. Every country whose two years differ mechanically gets prose that says how; every country whose years agree keeps one prose without duplication.
2. **Citation integrity** — the two known false countersignatures are repaired with documents that actually publish the figures, and the suite gains a structural gate so a source URL that could not possibly publish anything (a bare origin, a homepage) can never countersign a row again.

## User Stories

### Year-aware explanations

1. As a visitor reading Italy's 2024 page, I want the "How it works" prose to describe the esonero contributivo the step-by-step beside it computes, so that the explanation and the arithmetic tell the same story.
2. As a visitor reading Italy's 2025 page, I want the prose to describe the year's tax-side credits without mentioning a payroll relief that year does not have, so that neither year borrows the other's law.
3. As a visitor switching a country page between 2025 and 2024, I want the prose to change exactly where the law changed and nowhere else, so that the difference between the two texts is itself information.
4. As a visitor, I want any figure the prose states to be the displayed year's own figure, so that the text never quotes a threshold or credit the panel beside it contradicts.
5. As a visitor reading a special regime's page, I want the regime's prose to be year-aware on the same terms as the general regime's, so that the two kinds of explanation hold the same standard.
6. As the site maintainer, I want a country whose mechanism is identical in both years to state its prose once, so that the common case costs no duplication and the two texts cannot drift apart.
7. As the site maintainer, I want the content suite to keep guaranteeing non-empty prose for every rule of every year and employment type, so that year-awareness cannot silently produce a blank explanation.
8. As the site maintainer, I want the prose of every country reviewed once against its 2024 parameters as part of this increment, so that Italy is the case that was noticed, not the only case that gets fixed.
9. As a visitor comparing a year-over-year delta, I want the mechanism prose to make the driver of a large delta legible (as Italy's esonero-to-credit swap drives its 2024→2025 delta), so that a surprising number comes with its reason.

### Citation integrity

10. As a reader checking Italy's 9.19% employee IVS rate, I want the countersign row's link to reach a document that publishes the FPLD 23.81/9.19 split, so that following the link confirms the claim instead of refuting it.
11. As a reader checking the 2024 sibling of that rate, I want a real 2024 document rather than the INPS homepage, so that the historical figure is as checkable as the current one.
12. As the site maintainer, I want the countersign suite to reject any row whose URL is a bare origin or homepage, so that a link that cannot possibly publish a figure can never stand as a countersignature.
13. As the site maintainer, I want every existing countersign row swept by that structural gate on the day it lands, so that the two Italian rows are proven to be the last of their kind rather than assumed to be.
14. As a reader of the methodology page, I want its description of countersignatures to remain true after this pass, so that the promise the page makes is one the suite actually enforces.
15. As the site maintainer, I want a wrong-document citation treated as a defect even when the figure it decorates is correct, so that "the number is right" never excuses "the evidence is wrong".

## Implementation Decisions

- **No new seams.** Both increments land inside the existing country-module boundary and the existing explanation seam: the one function that turns a rule into its explanation already receives the rule's year and parameters, and the countersign suite already owns every source row. Nothing outside the tax library and its tests changes shape.
- **Mechanism prose becomes params-driven**, on the exact pattern the bracket table and parameters panel already follow: the country content's mechanism becomes a function of the parameters and employment type, and a regime's mechanism a function of its parameters. A country whose prose does not vary by year implements it as a constant — the common case reads as it always has, one string array, stated once.
- **Prose may interpolate the year's own figures** where naming a number makes the text clearer, because a params-driven prose can only ever quote the displayed year's values. It is never required to: mechanics without numbers remain fine prose.
- **The whole-dataset prose review** is part of increment 1, not a separate task: each of the 31 countries' prose is read once against its 2024 parameters, and forked only where the two years' law differs mechanically (a relief that exists in one year, a credit replaced by another — not a threshold that merely moved). Italy is known to need the fork; the review decides who else does.
- **The structural URL gate** rejects a countersign row whose URL has no path beyond the origin (a homepage cannot publish a figure) and runs over every row, both years, all countries. It is a shape check, not a reachability check: link rot and content drift stay out of scope, as does fetching anything at test time.
- **The two Italian repairs** are source-hunting, not modeling: find the INPS publication that actually prints the FPLD contribution split for 2025 and for 2024, and re-point the two rows at them. If INPS publishes the split only in a document that also requires reinterpretation of the row's wording, the wording moves with the URL — the row's claim and its document must agree exactly.
- **The false-countersignature rule from spec 004 stands**: where no document publishes a figure (Italy's 30% employer stand-in), the honest state remains disclosure without a countersign row — this spec adds no pressure to invent one.

## Testing Decisions

- A good test asserts external behaviour at the established seams — a rule in, an explanation out; a countersign row's shape, not the network's state — never the internals of a country's content function.
- **The content suite** extends its existing guarantee (non-empty prose for every country and employment type) to every rule of every year, and gains the assertion that Italy's two years produce different employee prose — the one fork this spec knows must exist, pinned so it cannot regress to a shared string.
- **The countersign suite** gains the structural URL gate as a property over all existing rows, in the same file, in the same voice as the covers-equals-keys equality it already enforces.
- **Fixtures, provenance, and engine invariants are untouched** — no number changes in this spec, and any diff that changes one is wrong.
- Prior art for every test exists: the content suite's per-country iteration, the countersign suite's whole-table properties, the regimes suite's regime-versus-general distinction. No new test file kinds.

## Out of Scope

- **New countries and regions** — the Balkans, the microstates, more Swiss cantons. Coverage grows in its own spec; this one repairs the layers around the coverage that exists.
- **New product features** — marginal-rate charts, a relocation diff view, prose search. Nothing user-facing is added beyond the corrected text and links.
- **Link reachability checking** — a CI job that fetches every source URL is worthwhile and separate; this spec's gate is structural only and runs offline.
- **A full manual re-audit of every countersign URL against its document's contents** — the 2024 pass already read each figure against a source; this spec fixes the two rows that pass proved wrong and closes the structural hole it found, but does not re-open the whole ledger.
- **Translating prose or any localisation** — the prose stays English.
- **The automated write path** (spec 002 increment 15) — untouched, as in spec 004.

## Further Notes

- Increment 1 is the user-visible one and the reason this spec exists: Italy's 2024 page currently computes a relief its own explanation has never heard of, and the 2024→2025 delta — the feature spec 004 made trustworthy — is exactly where a reader most needs the prose to explain what changed.
- Increment 2 is small and sharp: two repairs and one gate. Its value is less the two links than the property that comes with them — after it lands, "every countersignature points somewhere that could publish its claim" is enforced, not hoped.
- The background task previously filed for year-aware prose is superseded by this spec and should be closed when increment 1 lands.
