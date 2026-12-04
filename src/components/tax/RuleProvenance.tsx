import { Badge } from "@/components/ui/badge";

export interface RuleStanding {
  taxYear: number;
  verifiedAt: string;
  autoUpdatedAt?: string;
  sourceName: string;
  sourceUrl: string;
  status: string;
}

const LABELS: Record<string, string> = {
  verified: "verified",
  draft: "draft — unverified",
  stale: "needs re-verification",
  unreviewed: "auto-updated — unreviewed",
};

const TONES: Record<string, string> = {
  verified: "border-emerald-500 text-emerald-600 dark:text-emerald-400",
  draft: "border-amber-500 text-amber-600 dark:text-amber-400",
  stale: "border-red-500 text-red-600 dark:text-red-400",
  unreviewed: "border-sky-500 text-sky-600 dark:text-sky-400",
};

export function RuleStatusBadge({ status, compact }: { status: string; compact?: boolean }) {
  return (
    <Badge variant="outline" className={`font-normal ${TONES[status] ?? ""}`}>
      {compact ? status : (LABELS[status] ?? status)}
    </Badge>
  );
}

export const rateStanding = (fx: { verifiedAt: string; autoUpdatedAt?: string }) =>
  fx.autoUpdatedAt ? `auto-updated ${fx.autoUpdatedAt}` : `verified ${fx.verifiedAt}`;

export function RuleProvenance({ rule }: { rule: RuleStanding }) {
  return (
    <>
      Tax year {rule.taxYear} ·{" "}
      {rule.status === "unreviewed" ? (
        <>
          auto-updated {rule.autoUpdatedAt ?? "recently"}, not yet checked by a person (last human
          check {rule.verifiedAt})
        </>
      ) : (
        <>last verified {rule.verifiedAt}</>
      )}{" "}
      ·{" "}
      <a
        href={rule.sourceUrl}
        target="_blank"
        rel="noreferrer"
        className="underline underline-offset-4"
      >
        {rule.sourceName}
      </a>
    </>
  );
}
