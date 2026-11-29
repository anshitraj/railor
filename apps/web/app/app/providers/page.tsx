import { redirect } from "next/navigation";

/** The provider directory is gone: comparing providers and finding a route cover it. Provider profile pages still live under /app/providers/[slug]. */
export default function ProvidersPage() {
  redirect("/app/compare");
}
