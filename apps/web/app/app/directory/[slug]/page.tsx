import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { getSession, requireSession } from "../../../../lib/auth";
import { hasDirectoryAccess } from "../../../../lib/directory-access";
import { DirectoryLocked } from "../../../../components/app/directory/directory-locked";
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
  // The title and description are directory data too.
  const session = await getSession();
  if (!session || !(await hasDirectoryAccess(session))) return { title: "Provider directory" };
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
  if (!(await hasDirectoryAccess(session))) return <DirectoryLocked />;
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
