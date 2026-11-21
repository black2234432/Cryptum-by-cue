import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { getAddress, isAddress } from "viem";
import { readLimitedText, RequestBodyTooLargeError } from "@/lib/request-body";
import { enforceSiweRateLimit, getSiweOrigin, hasExpectedOrigin, NO_STORE_HEADERS, sha256, SIWE_CHAIN_ID, SIWE_STATEMENT } from "@/lib/siwe-auth";
import { siweOriginErrorResponse, siwePublicErrorResponse } from "@/lib/siwe-public-error";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const origin = getSiweOrigin();
  if (!origin) return siweOriginErrorResponse();
  if (!hasExpectedOrigin(request, origin)) return siweOriginErrorResponse();

  const rateLimit = await enforceSiweRateLimit(request, "siwe-challenge");
  if (rateLimit === "limited") return siwePublicErrorResponse(429);
  if (rateLimit === "unavailable") return siwePublicErrorResponse(503);

  let bodyText: string;
  try {
    bodyText = await readLimitedText(request, 1024);
  } catch (error) {
    return siwePublicErrorResponse(error instanceof RequestBodyTooLargeError ? 413 : 400);
  }

  let body: unknown;
  try {
    body = JSON.parse(bodyText);
  } catch {
    return siwePublicErrorResponse(400);
  }
  const rawAddress = typeof body === "object" && body !== null && !Array.isArray(body) ? (body as { address?: unknown }).address : null;
  if (typeof rawAddress !== "string" || !isAddress(rawAddress, { strict: false })) {
    return siwePublicErrorResponse(400);
  }

  const address = getAddress(rawAddress);
  const issuedAt = new Date();
  const expiresAt = new Date(issuedAt.getTime() + 5 * 60 * 1000);
  const nonce = randomBytes(32).toString("hex");
  const message = [
    `${origin.protocol}//${origin.host} wants you to sign in with your Ethereum account:`,
    address,
    "",
    SIWE_STATEMENT,
    "",
    `URI: ${origin.origin}`,
    "Version: 1",
    `Chain ID: ${SIWE_CHAIN_ID}`,
    `Nonce: ${nonce}`,
    `Issued At: ${issuedAt.toISOString()}`,
    `Expiration Time: ${expiresAt.toISOString()}`,
  ].join("\n");

  try {
    const pruneBefore = new Date(Date.now() - 24 * 60 * 60 * 1000);
    await Promise.all([
      prisma.siweNonce.deleteMany({ where: { expiresAt: { lt: pruneBefore } } }),
      prisma.walletSession.deleteMany({ where: { expiresAt: { lt: pruneBefore } } }),
    ]);
    await prisma.siweNonce.create({
      data: {
        nonceHash: sha256(nonce),
        walletAddress: address,
        messageHash: sha256(message),
        issuedAt,
        expiresAt,
      },
    });
  } catch {
    return siwePublicErrorResponse(503);
  }

  return NextResponse.json({ message }, { headers: NO_STORE_HEADERS });
}
