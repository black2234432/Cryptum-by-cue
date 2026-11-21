import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { isAddress } from "viem";
import { prisma } from "@/lib/prisma";
import { getPlatformConfig, USDC_TOKEN_ADDRESS } from "@/lib/platform-config";
import { enforceRateLimit } from "@/lib/rate-limit";
import { DEFAULT_PLATFORM_FEE_BPS } from "@/lib/wager";
import { readLimitedText, RequestBodyTooLargeError } from "@/lib/request-body";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function adminAuthorized(request: Request) {
  const expected = process.env.ADMIN_CONFIG_TOKEN;
  if (!expected) return false;
  const supplied = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? "";
  const expectedBuffer = Buffer.from(expected);
  const suppliedBuffer = Buffer.from(supplied);
  return expectedBuffer.length === suppliedBuffer.length && timingSafeEqual(expectedBuffer, suppliedBuffer);
}

function unauthorized() {
  return NextResponse.json(
    { error: "UNAUTHORIZED" },
    { status: 401, headers: { "Cache-Control": "no-store" } },
  );
}

async function rateLimitAdmin(request: Request) {
  const hashSecret = process.env.RATE_LIMIT_HASH_SECRET;
  if (!hashSecret) throw new Error("RATE_LIMIT_HASH_SECRET_NOT_CONFIGURED");
  const forwardedIp = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
  const subject = createHmac("sha256", hashSecret).update(forwardedIp).digest("hex");
  await enforceRateLimit("admin-config", subject);
}

async function adminGate(request: Request) {
  if (!adminAuthorized(request)) return unauthorized();
  try {
    await rateLimitAdmin(request);
  } catch {
    return NextResponse.json({ error: "ADMIN_RATE_LIMIT_UNAVAILABLE" }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
  return null;
}

export async function GET(request: Request) {
  const denied = await adminGate(request);
  if (denied) return denied;
  try {
    const config = await getPlatformConfig();
    return NextResponse.json({
      usdcTokenAddress: USDC_TOKEN_ADDRESS,
      usdcRecipientAddress: config.recipientAddress,
      platformFeePercent: config.feePercent,
      recipientConfigured: config.recipientConfigured,
      source: config.source,
      realTransfersEnabled: false,
    }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ error: "ADMIN_SETTINGS_UNAVAILABLE" }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}

export async function PUT(request: Request) {
  const denied = await adminGate(request);
  if (denied) return denied;

  let recipientInput: string;
  let requestedFee: unknown;
  try {
    const bodyText = await readLimitedText(request, 2048);
    const body: unknown = JSON.parse(bodyText);
    if (!body || typeof body !== "object" || Array.isArray(body)) throw new Error("INVALID_BODY");
    const record = body as { usdcRecipientAddress?: unknown; platformFeePercent?: unknown };
    if (typeof record.usdcRecipientAddress !== "string" || record.usdcRecipientAddress.trim().length > 42) throw new Error("INVALID_RECIPIENT");
    recipientInput = record.usdcRecipientAddress;
    requestedFee = record.platformFeePercent;
  } catch (error) {
    const tooLarge = error instanceof RequestBodyTooLargeError;
    return NextResponse.json(
      { error: tooLarge ? "REQUEST_TOO_LARGE" : "INVALID_ADMIN_SETTINGS" },
      { status: tooLarge ? 413 : 400, headers: { "Cache-Control": "no-store" } },
    );
  }

  if (requestedFee !== undefined && (typeof requestedFee !== "string" || Number(requestedFee) !== DEFAULT_PLATFORM_FEE_BPS / 100)) {
    return NextResponse.json({ error: "PLATFORM_FEE_LOCKED", message: "Les frais de plateforme restent fixés à 1,50 %." }, { status: 409, headers: { "Cache-Control": "no-store" } });
  }

  const recipient = recipientInput.trim();
  if (recipient && !isAddress(recipient)) {
    return NextResponse.json({ error: "INVALID_RECIPIENT_ADDRESS", message: "Saisissez une adresse EVM valide ou laissez le champ vide." }, { status: 400, headers: { "Cache-Control": "no-store" } });
  }

  try {
    const updatedByHash = createHash("sha256").update(process.env.ADMIN_CONFIG_TOKEN ?? "").digest("hex");
    const updated = await prisma.$transaction(async (tx) => {
      const config = await tx.platformConfig.upsert({
        where: { id: "singleton" },
        create: { id: "singleton", usdcRecipientAddress: recipient || null, recipientConfiguredByAdmin: true, platformFeeBps: DEFAULT_PLATFORM_FEE_BPS, updatedByHash },
        update: { usdcRecipientAddress: recipient || null, recipientConfiguredByAdmin: true, platformFeeBps: DEFAULT_PLATFORM_FEE_BPS, updatedByHash },
      });
      await tx.auditLog.create({
        data: {
          action: "PLATFORM_CONFIG_UPDATED",
          targetType: "PlatformConfig",
          targetId: "singleton",
          metadata: { recipientConfigured: Boolean(recipient), platformFeeBps: DEFAULT_PLATFORM_FEE_BPS },
        },
      });
      return config;
    });
    return NextResponse.json({
      usdcTokenAddress: USDC_TOKEN_ADDRESS,
      usdcRecipientAddress: updated.usdcRecipientAddress ?? "",
      recipientConfigured: Boolean(updated.recipientConfiguredByAdmin && updated.usdcRecipientAddress && isAddress(updated.usdcRecipientAddress)),
      platformFeePercent: (DEFAULT_PLATFORM_FEE_BPS / 100).toFixed(2),
      realTransfersEnabled: false,
    }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ error: "ADMIN_SETTINGS_UNAVAILABLE" }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
