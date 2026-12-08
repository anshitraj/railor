import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { RailorLogo } from "../../../components/brand";
import { MatchupView } from "../../../components/price/matchup-view";
import { SharePanel } from "../../../components/share/share-panel";
import { gatewayMatchup, parseMatchup } from "../../../lib/gateway-matchup";

type Props = { params: Promise<{ pair: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const pair = parseMatchup((await params).pair);
  if (!pair) return { title: "Gateway comparison" };
  const matchup = gatewayMatchup(...pair);
  const title = `${pair[0].name} vs ${pair[1].name}: fees and settlement`;
  return {
    title,
    description: matchup.verdict,
    openGraph: { title, description: matchup.verdict },
    twitter: { card: "summary_large_image", title, description: matchup.verdict },
    // Made to be shared by link, not to turn the price list into search results.
    robots: { index: false, follow: true },
  };
}

/** Public, so anyone a comparison is sent to can read it without an account. */
export default async function MatchupPage({ params }: Props) {
  const pair = parseMatchup((await params).pair);
  if (!pair) notFound();
  const [a, b] = pair;
  return (
    <main id="main" className="mx-auto flex w-[min(900px,calc(100%-2rem))] flex-col gap-6 py-8">
      <header className="flex flex-wrap items-center gap-3">
        <Link href="/" className="flex items-center" aria-label="Railor home">
          <RailorLogo height={34} />
        </Link>
        <span className="flex-1" />
        <Link href="/login?next=%2Fapp%2Fcompare%3Ftype%3Dgateways" className="rounded-full bg-[var(--color-ink)] px-4 py-2 text-[13px] font-semibold text-white">
          Compare other gateways
        </Link>
      </header>
      <h1 className="text-[30px] font-bold tracking-tight">{a.name} vs {b.name}</h1>
      <MatchupView a={a} b={b} matchup={gatewayMatchup(a, b)} />
      <SharePanel path={`/vs/${a.slug}-vs-${b.slug}`} title={`${a.name} vs ${b.name}`} />
    </main>
  );
}
