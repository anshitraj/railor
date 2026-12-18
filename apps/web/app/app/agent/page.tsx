import { redirect } from "next/navigation";

/** Keep bookmarks working after retiring the standalone route finder. */
export default function AgentPage() {
  redirect("/app/ask");
}
