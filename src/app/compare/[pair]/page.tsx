import type { Metadata } from "next";
import { countries } from "@/lib/tax/countries";
import { pairSlug, parsePairSlug } from "@/lib/tax/pairModel";
import { ComparePairClient } from "./ComparePairClient";

/** every ordered pair, because "Germany vs France" and "France vs Germany" are both searched for */
export function generateStaticParams() {
  return countries.flatMap((a) =>
    countries.filter((b) => b.code !== a.code).map((b) => ({ pair: pairSlug(a.code, b.code) })),
  );
}

const nameOf = (code: string) => countries.find((c) => c.code === code)?.name;

export async function generateMetadata({
  params,
}: PageProps<"/compare/[pair]">): Promise<Metadata> {
  const { pair } = await params;
  const codes = parsePairSlug(pair);
  const names = codes?.map(nameOf);
  if (!names || !names[0] || !names[1]) return { title: "Comparison not found — TaxAtlas" };
  return {
    title: `${names[0]} vs ${names[1]} — net salary compared — TaxAtlas`,
    description: `${names[0]} and ${names[1]} side by side: net take-home pay, income tax, social contributions and total employer cost for the same household — with official sources and verification dates.`,
  };
}

export default async function Page({ params }: PageProps<"/compare/[pair]">) {
  const { pair } = await params;
  return <ComparePairClient slug={pair} />;
}
