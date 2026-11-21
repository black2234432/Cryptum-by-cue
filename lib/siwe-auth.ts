import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { enforceRateLimit } from "@/lib/rate-limit";

export { getSiweOrigin, hasExpectedOrigin } from "./siwe-origin";

export const SIWE_CHAIN_ID = 137;
export const SIWE_STATEMENT = "Connexion à Cryptum Chess Arena. Cette signature confirme uniquement votre identité et ne permet aucun transfert ni aucune approbation de jeton.";
export const SESSION_COOKIE = "cryptum_session";
export const SESSION_TTL_SECONDS = 12 * 60 * 60;
export const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, max-age=0",
  Pragma: "no-cache",
};

export function sha256(value: string): string {
  return createHash("sha256").update(value, "utf8").digest("hex");
}

export function secureHashEquals(left: string, right: string): boolean {
  if (!/^[a-f0-9]{64}$/i.test(left) || !/^[a-f0-9]{64}$/i.test(right)) return false;
  return timingSafeEqual(Buffer.from(left, "hex"), Buffer.from(right, "hex"));
}

export async function enforceSiweRateLimit(request: Request, action: "siwe-challenge" | "siwe-verify"): Promise<"limited" | "unavailable" | null> {
  const secret = process.env.RATE_LIMIT_HASH_SECRET;
  if (!process.env.REDIS_URL || !secret) return process.env.NODE_ENV === "production" ? "unavailable" : null;

  const forwardedIp = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  const subject = forwardedIp || request.headers.get("x-real-ip")?.trim() || "unknown";
  const pseudonymousSubject = createHmac("sha256", secret).update(subject).digest("hex");
  try {
    await enforceRateLimit(action, pseudonymousSubject);
    return null;
  } catch (error) {
    return error instanceof Error && error.message === "RATE_LIMITED" ? "limited" : "unavailable";
  }
}
