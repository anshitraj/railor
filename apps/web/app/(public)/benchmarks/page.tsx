import { PageHeader } from "../../../components/marketing/page-header";
import { BenchmarkExplorer } from "../../../components/marketing/benchmark-explorer";
import { pageMetadata } from "../../../lib/seo";

export const metadata = pageMetadata({
  title: "Provider benchmarks",
  description: "Compare historical transfer quotes and fee estimates against daily mid-market values for the same amount. Inspect the source behind each observation.",
  path: "/benchmarks",
});

export default function BenchmarksPage() {
  return (
    <div className="grid min-w-0 gap-7">
      <PageHeader eyebrow="Price history" title="Provider benchmarks">
        <p>See how much each provider quoted for the same transfer and how far those payouts were from the daily mid-market value.</p>
      </PageHeader>
      <BenchmarkExplorer />
    </div>
  );
}
