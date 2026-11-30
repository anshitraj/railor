import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

/** Setting up an agent now lives on Connect via AI; old links and the chosen client carry over. */
export default async function AgentSetupPage({ searchParams }: { searchParams: Promise<{ client?: string }> }) {
  const { client } = await searchParams;
  redirect(client ? `/app/developers/ai?client=${encodeURIComponent(client)}` : "/app/developers/ai");
}
