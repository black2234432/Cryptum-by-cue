import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { createPublicClient, getAddress, http, isAddress, recoverMessageAddress, type Address, type Hex } from "viem";
import { polygon } from "viem/chains";
import { parseSiweMessage, validateSiweMessage, verifySiweMessage } from "viem/siwe";
import { readLimitedText, RequestBodyTooLargeError } from "@/lib/request-body";
import { enforceSiweRateLimit, getSiweOrigin, hasExpectedOrigin, NO_STORE_HEADERS, secureHashEquals, SESSION_COOKIE, SESSION_TTL_SECONDS, sha256, SIWE_CHAIN_ID, SIWE_STATEMENT } from "@/lib/siwe-auth";
import { siweOriginErrorResponse, siwePublicErrorResponse } from "@/lib/siwe-public-error";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";

class ChallengeAlreadyUsedError extends Error {}

function isHexSignature(value: string): boolean {
  return /^0x(?:[0-9a-fA-F]{2})+$/.test(value);
}

async function verifyWalletSignature(address: Address, message: string, signature: Hex, origin: URL, nonce: string): Promise<boolean | null> {
  try {
    const recovered = await recoverMessageAddress({ message, signature });
    if (getAddress(recovered) === address) return true;
  } catch {
    // Smart-contract wallets and non-ECDSA signatures are checked against Polygon below.
  }

  const rpcUrl = process.env.POLYGON_RPC_URL || "https://polygon-rpc.com";
  const publicClient = createPublicClient({ chain: polygon, transport: http(rpcUrl, { timeout: 5_000 }) });
  try {
    return await verifySiweMessage(publicClient, {
      address,
      domain: origin.host,
      message,
      nonce,
      scheme: origin.protocol.slice(0, -1),
      signature,
      time: new Date(),
    });
  } catch {
    return null;
  }
}

export async function POST(request: Request) {
  const origin = getSiweOrigin();
  if (!origin) return siweOriginErrorResponse();
  if (!hasExpectedOrigin(request, origin)) return siweOriginErrorResponse();

  const rateLimit = await enforceSiweRateLimit(request, "siwe-verify");
  if (rateLimit === "limited") return siwePublicErrorResponse(429);
  if (rateLimit === "unavailable") return siwePublicErrorResponse(503);

  let bodyText: string;
  try {
    bodyText = await readLimitedText(request, 12_288);
  } catch (error) {
    return siwePublicErrorResponse(error instanceof RequestBodyTooLargeError ? 413 : 400);
  }

  let body: unknown;
  try {
    body = JSON.parse(bodyText);
  } catch {
    return siwePublicErrorResponse(400);
  }
  const record = typeof body === "object" && body !== null && !Array.isArray(body) ? body as { message?: unknown; signature?: unknown } : null;
  if (typeof record?.message !== "string" || record.message.length > 4096 || typeof record.signature !== "string" || record.signature.length > 8192 || !isHexSignature(record.signature)) {
    return siwePublicErrorResponse(400);
  }

  const message = record.message;
  const signature = record.signature as Hex;
  let parsed: ReturnType<typeof parseSiweMessage>;
  try {
    parsed = parseSiweMessage(message);
  } catch {
    return siwePublicErrorResponse(401);
  }

  const now = new Date();
  if (
    !parsed.address ||
    !parsed.domain ||
    !parsed.uri ||
    !parsed.nonce ||
    !parsed.issuedAt ||
    !parsed.expirationTime ||
    parsed.version !== "1" ||
    parsed.chainId !== SIWE_CHAIN_ID ||
    parsed.domain !== origin.host ||
    parsed.uri !== origin.origin ||
    parsed.scheme !== origin.protocol.slice(0, -1) ||
    parsed.statement !== SIWE_STATEMENT ||
    parsed.resources?.length ||
    parsed.requestId ||
    parsed.notBefore
  ) {
    return siwePublicErrorResponse(401);
  }

  let address: Address;
  try {
    if (!isAddress(parsed.address, { strict: false })) throw new Error("invalid address");
    address = getAddress(parsed.address);
  } catch {
    return siwePublicErrorResponse(401);
  }
  const nonce = parsed.nonce;
  if (parsed.address !== address || !/^[a-f0-9]{64}$/i.test(nonce)) {
    return siwePublicErrorResponse(401);
  }

  let challenge;
  try {
    challenge = await prisma.siweNonce.findUnique({ where: { nonceHash: sha256(nonce) } });
  } catch {
    return siwePublicErrorResponse(503);
  }
  if (
    !challenge ||
    challenge.consumedAt ||
    challenge.expiresAt.getTime() <= now.getTime() ||
    challenge.walletAddress !== address ||
    parsed.issuedAt.getTime() !== challenge.issuedAt.getTime() ||
    parsed.expirationTime.getTime() !== challenge.expiresAt.getTime() ||
    parsed.issuedAt.getTime() > now.getTime() + 30_000 ||
    !secureHashEquals(challenge.messageHash, sha256(message))
  ) {
    return siwePublicErrorResponse(401);
  }

  const validMessage = validateSiweMessage({
    address,
    domain: origin.host,
    nonce,
    scheme: origin.protocol.slice(0, -1),
    message: parsed,
    time: now,
  });
  if (!validMessage) return siwePublicErrorResponse(401);

  const signatureValid = await verifyWalletSignature(address, message, signature, origin, nonce);
  if (signatureValid === null) return siwePublicErrorResponse(503);
  if (!signatureValid) return siwePublicErrorResponse(401);

  const sessionToken = randomBytes(32).toString("base64url");
  const sessionExpiresAt = new Date(Date.now() + SESSION_TTL_SECONDS * 1000);
  try {
    await prisma.$transaction(async (transaction) => {
      const consumed = await transaction.siweNonce.updateMany({
        where: {
          nonceHash: sha256(nonce),
          walletAddress: address,
          messageHash: challenge.messageHash,
          consumedAt: null,
          expiresAt: { gt: now },
        },
        data: { consumedAt: now },
      });
      if (consumed.count !== 1) throw new ChallengeAlreadyUsedError();
      await transaction.walletSession.create({
        data: {
          tokenHash: sha256(sessionToken),
          walletAddress: address,
          expiresAt: sessionExpiresAt,
        },
      });
    });
  } catch (error) {
    if (error instanceof ChallengeAlreadyUsedError) return siwePublicErrorResponse(401);
    return siwePublicErrorResponse(503);
  }

  const response = NextResponse.json(
    { authenticated: true, address, chainId: SIWE_CHAIN_ID, expiresAt: sessionExpiresAt.toISOString() },
    { headers: NO_STORE_HEADERS },
  );
  response.cookies.set(SESSION_COOKIE, sessionToken, {
    httpOnly: true,
    secure: true,
    sameSite: "lax",
    path: "/",
    expires: sessionExpiresAt,
    maxAge: SESSION_TTL_SECONDS,
  });
  return response;
}
