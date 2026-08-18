import type { Metadata } from "next";
import { countries } from "@/lib/tax/countries";
import { CountryPageClient } from "./CountryPageClient";

export function generateStaticParams() {
  return countries.map((c) => ({ code: c.code.toLowerCase() }));
}

export async function generateMetadata({
  params,
}: PageProps<"/country/[code]">): Promise<Metadata> {
  const { code } = await params;
  const country = countries.find((c) => c.code.toLowerCase() === code.toLowerCase());
  if (!country) return { title: "Country not found — TaxAtlas" };
  return {
    title: `${country.name} salary tax calculator — TaxAtlas`,
    description: `Net take-home pay in ${country.name}: income tax brackets, social contributions, marginal and effective rates for employees and the self-employed — with official sources and verification dates.`,
  };
}

export default async function Page({ params }: PageProps<"/country/[code]">) {
  const { code } = await params;
  return <CountryPageClient code={code.toUpperCase()} />;
}
