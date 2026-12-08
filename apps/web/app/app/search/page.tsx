import { redirect } from "next/navigation";
import { requireSession } from "../../../lib/auth";

export const metadata = { title: "Provider directory" };
export const dynamic = "force-dynamic";

export default async function SearchPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string | string[] }>;
}) {
  await requireSession();
  const params = await searchParams;
  const raw = Array.isArray(params.q) ? params.q[0] : params.q;
  const q = typeof raw === "string" ? raw.trim().slice(0, 200) : "";
  redirect(q ? `/app/directory?q=${encodeURIComponent(q)}` : "/app/directory");
}
