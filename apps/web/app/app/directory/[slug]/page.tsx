import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { requireSession } from "../../../../lib/auth";
import { isFeatureClosed } from "../../../../lib/coming-soon";
import { loadDirectoryProviderBySlug } from "../../../../lib/provider-directory-catalog";
import { DirectoryDetailView } from "../../../../components/app/directory/directory-detail";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const result = await loadDirectoryProviderBySlug(slug);
  if (!result) return { title: "Provider not found" };
  return {
    title: `${result.record.name} · Provider directory`,
    description: result.record.summary ?? undefined,
  };
}

export default async function DirectoryProviderPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const session = await requireSession();
  const { slug } = await params;
  const result = await loadDirectoryProviderBySlug(slug);

  if (!result) {
    notFound();
  }

  if (result.canonicalSlug !== slug.trim().toLowerCase()) {
    redirect(`/app/directory/${encodeURIComponent(result.canonicalSlug)}`);
  }

  const canUseAsk = !isFeatureClosed("ask", session.user.isAdmin);
  return <DirectoryDetailView record={result.record} canUseAsk={canUseAsk} />;
}
