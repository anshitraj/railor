import { ComparisonWidget } from "../../../../components/fx/widget";
import { readWidget } from "../../../../lib/published-widgets";

export const dynamic = "force-dynamic";
export const metadata = { title: "Compare transfers", robots: { index: false, follow: false } };
export const viewport = { width: "device-width", initialScale: 1 };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const config = await readWidget((await params).id);
  return <main id="main">{config ? <ComparisonWidget config={config}/> :
    <p className="p-5">This widget is unavailable. <a className="underline" href="/" target="_blank" rel="noopener noreferrer">Compare on Railor</a></p>}</main>;
}
