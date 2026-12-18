"use server";

import { revalidatePath } from "next/cache";
import { requireSession } from "../../../lib/auth";
import { consumeLimit } from "../../../lib/rate-limit";
import { redeemSundayCode } from "../../../lib/sunday-access";

export async function unlockSunday(input: string) {
  const session = await requireSession();
  if (!session.organization) return { error: "Finish setting up your workspace first." };
  if (!await consumeLimit("sunday-invite", session.user.id, 8, 600_000)) {
    return { error: "Too many attempts. Try again in 10 minutes." };
  }
  if (typeof input !== "string" || input.length > 64 || !await redeemSundayCode(session.user, input)) {
    return { error: "Check your sign-in email and use the latest code. Codes expire after 7 days and work only once." };
  }
  revalidatePath("/app", "layout");
  return { error: null };
}
