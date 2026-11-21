import { NextResponse } from "next/server";
import { createHmac } from "node:crypto";
import { enforceRateLimit } from "@/lib/rate-limit";
import { readLimitedText, RequestBodyTooLargeError } from "@/lib/request-body";

export const runtime = "nodejs";

const demoMatches = [
  { id: "demo-1", player: "LunaRook", rating: 1392, timeControl: "3+2", stakeUsdc: "5.00", status: "OPEN" },
  { id: "demo-2", player: "AtlasKnight", rating: 1517, timeControl: "5+0", stakeUsdc: "10.00", status: "OPEN" },
  { id: "demo-3", player: "MiraZen", rating: 1428, timeControl: "3+0", stakeUsdc: "1.00", status: "OPEN" },
];

export async function GET() {
  return NextResponse.json(
    { matches: demoMatches, demoOnly: true, note: "Données de présentation, aucun joueur ni enjeu réel." },
    { headers: { "Cache-Control": "no-store" } },
  );
}

export async function POST(request: Request) {
  try {
    await readLimitedText(request, 2048);
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof RequestBodyTooLargeError ? "REQUEST_TOO_LARGE" : "INVALID_BODY", fundsMoved: false },
      { status: error instanceof RequestBodyTooLargeError ? 413 : 400, headers: { "Cache-Control": "no-store" } },
    );
  }

  const hashSecret = process.env.RATE_LIMIT_HASH_SECRET;
  if (!hashSecret) {
    return NextResponse.json(
      { error: "MATCH_CREATION_UNAVAILABLE", fundsMoved: false },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
  const forwardedIp = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  const subject = createHmac("sha256", hashSecret).update(forwardedIp || "unknown").digest("hex");
  try {
    await enforceRateLimit("create-match", subject);
  } catch (error) {
    const rateLimited = error instanceof Error && error.message === "RATE_LIMITED";
    return NextResponse.json(
      { error: rateLimited ? "RATE_LIMITED" : "MATCH_CREATION_UNAVAILABLE", fundsMoved: false },
      { status: rateLimited ? 429 : 503, headers: { "Cache-Control": "no-store" } },
    );
  }

  return NextResponse.json(
    {
      error: "REAL_WAGERING_DISABLED",
      message: "La création de match en ligne est désactivée en mode démo.",
      fundsMoved: false,
    },
    { status: 503, headers: { "Cache-Control": "no-store" } },
  );
}
