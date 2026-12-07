import { redirect } from "next/navigation";
import { pageMetadata } from "../../../../lib/seo";

export const metadata = pageMetadata({
  title: "Public Remittance & Payment Providers",
  description: "Explore the money transfer operators, global banks and business payment infrastructure listed on Railor.",
  path: "/prices/providers",
});

export default function PricingProvidersPage() {
  redirect("/providers");
}
