import { NextResponse } from "next/server";
import { quoteEqualStake } from "@/lib/wager";
import { getPlatformConfig } from "@/lib/platform-config";
import { readLimitedText, RequestBodyTooLargeError } from "@/lib/request-body";

export const runtime = "nodejs";

export async function POST(request: Request) {
  let bodyText: string;
  try {
    bodyText = await readLimitedText(request, 1024);
  } catch (error) {
    if (error instanceof RequestBodyTooLargeError) {
      return NextResponse.json({ error: "REQUEST_TOO_LARGE" }, { status: 413, headers: { "Cache-Control": "no-store" } });
    }
    return NextResponse.json({ error: "INVALID_STAKE", message: "Requête invalide." }, { status: 400, headers: { "Cache-Control": "no-store" } });
  }

  try {
    const body: unknown = JSON.parse(bodyText);
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return NextResponse.json({ error: "INVALID_STAKE", message: "Requête invalide." }, { status: 400, headers: { "Cache-Control": "no-store" } });
    }
    const stake = (body as { stake?: unknown }).stake;
    if (typeof stake !== "string" || stake.trim().length > 16) {
      return NextResponse.json({ error: "INVALID_STAKE", message: "La mise doit être une valeur USDC courte." }, { status: 400, headers: { "Cache-Control": "no-store" } });
    }
    const config = await getPlatformConfig();
    const quote = quoteEqualStake(stake.trim(), config.feeBps);
    return NextResponse.json({ ...quote, currency: "USDC", chainId: 137, demoOnly: true }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Requête invalide.";
    return NextResponse.json({ error: "INVALID_STAKE", message }, { status: 400, headers: { "Cache-Control": "no-store" } });
  }
}
