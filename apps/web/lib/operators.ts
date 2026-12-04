import { createHash } from "node:crypto";

/**
 * Who may use /admin and unreleased internal features. Only these accounts, whatever the database says.
 * The addresses are kept as SHA-256 fingerprints because this repository is public. Sign-in proves ownership
 * of an address: a one-time email link, or an email Google or GitHub reports as verified.
 *
 * To change who is an operator, replace a fingerprint with the output of:
 *   node -e "console.log(require('crypto').createHash('sha256').update('name@example.com').digest('hex'))"
 */
export const OPERATOR_FINGERPRINTS = [
  "b84f25db931ca666e5563d549fd7c43752394a068bdaffce556b97272cc37cd6",
  "ed704ee6d5f16cd75ea7dfbe33a295a59c36cb4adbfa1cba11d9efd241820eae",
  "596ad8b79162d373f28b19e78b5309e3fa6d531347e1a99e6e803c82de4dbb92",
];

const fingerprint = (email: string) => createHash("sha256").update(email.trim().toLowerCase()).digest("hex");

/**
 * The database's operator flag counts only on a throwaway embedded database (browser tests,
 * offline development): never on Vercel or Cloud Run, never against a real Postgres.
 */
export function isOperatorAccount(user: { email: string; isAdmin: boolean }, allowed: readonly string[] = OPERATOR_FINGERPRINTS): boolean {
  if (allowed.includes(fingerprint(user.email))) return true;
  const throwaway = !process.env.DATABASE_URL?.trim() && !process.env.VERCEL && !process.env.K_SERVICE;
  return throwaway && user.isAdmin;
}
