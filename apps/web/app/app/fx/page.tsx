import { requirePageSession } from "../../../lib/auth";
import { renderFxWorkspace } from "../../../components/fx/workspace";

export const metadata = { title: "Business FX monitor" };
export default async function Page() {
  const session = await requirePageSession();
  return renderFxWorkspace("monitor", session);
}
