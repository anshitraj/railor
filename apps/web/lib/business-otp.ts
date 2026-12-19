import "server-only";
import { randomBytes, randomInt, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";

const derive = promisify(scrypt);

async function digest(userId: string, email: string, code: string, salt: string) {
  const context = JSON.stringify([userId, email.trim().toLowerCase(), code.trim()]);
  return await derive(context, salt, 32) as Buffer;
}

/** Only this salted digest is persisted. Expiry and failed attempts live on the challenge. */
export async function createWorkEmailOtp(userId: string, email: string) {
  const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
  const salt = randomBytes(16).toString("hex");
  const hash = await digest(userId, email, code, salt);
  return { code, codeHash: salt + "." + hash.toString("hex") };
}

export async function verifyWorkEmailOtp(codeHash: string, userId: string, email: string, code: string) {
  if (!/^\d{6}$/.test(code.trim()) || !/^[a-f0-9]{32}\.[a-f0-9]{64}$/.test(codeHash)) return false;
  const [salt, hash] = codeHash.split(".");
  return timingSafeEqual(await digest(userId, email, code, salt!), Buffer.from(hash!, "hex"));
}
