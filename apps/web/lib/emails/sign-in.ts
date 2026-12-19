import { MAGIC_LINK_MINUTES } from "../auth-constants";
import type { MailMessage } from "../mail";
import { codePanel, transaction } from "./transaction";

export function createSignInEmail(email: string, verificationUrl: string, code: string): MailMessage {
  const url = new URL(verificationUrl);
  if (!["http:", "https:"].includes(url.protocol) || url.username || url.password) {
    throw new Error("Invalid sign-in email URL");
  }
  const title = "Login verification code";
  const intro = `Enter the code in your original tab or use the button below to sign in as ${email}.`;
  const expiry = `Valid for ${MAGIC_LINK_MINUTES} minutes · Single use`;
  const note = "Never share your code or sign-in link. If you didn’t request this email, you can ignore it.";
  return {
    to: email,
    subject: "Your Railor login verification code",
    text: [title, intro, code, expiry, "Verify email and sign in", verificationUrl, note].join("\n\n"),
    ...transaction({
      section: "Sign-in", title, intro,
      bodyHtml: codePanel(code, expiry),
      action: { label: "Verify email and sign in", url: verificationUrl },
      note,
    }),
  };
}
