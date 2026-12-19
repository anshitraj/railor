import type { MailMessage } from "../mail";
import { escapeHtml as esc } from "./layout";
import { codePanel, details, transaction } from "./transaction";

export function workEmail(to: string, code: string, minutes: number): MailMessage {
  const intro = `Enter this code in Railor to verify ${to} for your business workspace.`;
  const expiry = `Expires in ${minutes} minutes`;
  const note = "Never share this code. If you didn’t request it, you can ignore this email.";
  return {
    to, subject: "Verify your Railor work email",
    text: [code, intro, expiry, note].join("\n\n"),
    ...transaction({ section: "Business", title: "Verify your work email", intro, bodyHtml: codePanel(code, expiry), note }),
  };
}

export function workspaceInvite(to: string, options: { organizationName: string; actorEmail: string; role: string }, url: string, days: number): MailMessage {
  const { actorEmail, organizationName, role } = options;
  const intro = `${actorEmail} invited you to join their workspace on Railor.`;
  const note = `This invitation expires in ${days} days. If you don’t recognize the sender, you can ignore it.`;
  return {
    to, subject: `Join ${organizationName} on Railor`,
    text: [intro, organizationName, "Role: " + role, "Accept: " + url, note].join("\n\n"),
    ...transaction({
      section: "Workspace invitation", title: "Join " + organizationName, intro,
      bodyHtml: details([["Invited email", to], ["Your role", role.charAt(0).toUpperCase() + role.slice(1)]]),
      action: { label: "Accept invitation", url }, note,
    }),
  };
}

export function sundayInvite(to: string, code: string, origin: string): MailMessage {
  const url = origin + "/sunday/invite#code=" + encodeURIComponent(code);
  const intro = "A Railor admin invited you to Sunday, Railor’s AI analyst for fintech teams. Sign in with this email address and select Unlock Sunday.";
  const note = "This invitation expires in 7 days and works once. Keep the code and link private.";
  const manual = "You can also enter this code in Sunday.";
  return {
    to, subject: "Your Railor Sunday invitation",
    text: [intro, url, manual, code, note].join("\n\n"),
    ...transaction({
      section: "Private invitation", title: "You’re invited to Sunday", intro,
      bodyHtml: codePanel(code, manual),
      action: { label: "Open Sunday invitation", url }, note,
    }),
  };
}

export function contactEmailMessage(input: {
  inbox: string; email: string; name: string; topic: string; message: string;
  account?: string; organization?: string;
}): MailMessage {
  const { inbox, email, name, topic, message, account, organization } = input;
  const identity = account ? account + (organization ? " (" + organization + ")" : "") : "Not signed in";
  const intro = name ? "Message from " + name : "Message from " + email;
  return {
    to: inbox, replyTo: email, subject: `Railor contact · ${topic} · ${name || email}`,
    text: [message, "", `From: ${name ? `${name} <${email}>` : email}`,
      `About: ${topic}`, account ? "Signed in as: " + identity : identity].join("\n"),
    ...transaction({
      section: "Contact form", title: topic, intro,
      bodyHtml: `<div style="padding:16px 18px;margin-top:18px;background:#f8f6f3;border-radius:10px;font-size:16px;line-height:24px;overflow-wrap:anywhere">${esc(message).replace(/\r?\n/g, "<br>")}</div>` +
        details([["Reply to", email], ["Account", identity]]),
      note: "Replying sends your response to the address entered on the form. It may differ from the signed-in account.",
    }),
  };
}
