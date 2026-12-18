import { requirePageSession } from "../../../lib/auth";
import { renderFxWorkspace } from "../../../components/fx/workspace";

export const metadata = { title: "Pricing intelligence" };
export default async function Page() {
  const session = await requirePageSession();
  return renderFxWorkspace("intelligence", session);
}
