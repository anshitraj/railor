"use client";

import { useEffect } from "react";
import Link from "next/link";
import { rememberSundayInvite } from "../../../lib/sunday-invite-link";

export default function InviteLink() {
  useEffect(() => {
    if (!window.location.hash) return;
    const fragment = window.location.hash;
    window.history.replaceState(window.history.state, "", window.location.pathname);
    rememberSundayInvite(fragment);
    window.location.replace("/app/sunday");
  }, []);

  return (
    <main className="mx-auto max-w-md px-6 py-20 text-center">
      <h1 className="text-2xl font-semibold">Sunday invitation</h1>
      <p className="mt-3">Sign in with the invited email. If the code is missing, enter it from your invitation.</p>
      <Link className="mt-5 inline-block underline" href="/app/sunday">Open Sunday</Link>
    </main>
  );
}
