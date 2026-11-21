import { createHash } from "node:crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { getAddress } from "viem";
import { getSiweOrigin, hasExpectedOrigin, NO_STORE_HEADERS, SESSION_COOKIE } from "@/lib/siwe-auth";
import { SIWE_ORIGIN_ERROR_STATUS, SIWE_PUBLIC_ERROR_BODY } from "@/lib/siwe-public-error";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";

const SESSION_TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;

function hashToken(token: string): string {
  return createHash("sha256").update(token, "utf8").digest("hex");
}

function unauthenticated() {
  return NextResponse.json({ authenticated: false }, { headers: NO_STORE_HEADERS });
}

function sessionError(status: number) {
  return NextResponse.json(
    { ...SIWE_PUBLIC_ERROR_BODY, authenticated: false },
    { status, headers: NO_STORE_HEADERS },
  );
}

export async function GET() {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;
  if (!token || !SESSION_TOKEN_PATTERN.test(token)) return unauthenticated();

  try {
    const session = await prisma.walletSession.findUnique({ where: { tokenHash: hashToken(token) } });
    if (!session || session.expiresAt.getTime() <= Date.now()) {
      if (session) await prisma.walletSession.deleteMany({ where: { tokenHash: hashToken(token) } });
      return unauthenticated();
    }
    return NextResponse.json(
      { authenticated: true, address: getAddress(session.walletAddress), chainId: 137, expiresAt: session.expiresAt.toISOString() },
      { headers: NO_STORE_HEADERS },
    );
  } catch {
    return sessionError(503);
  }
}

export async function DELETE(request: Request) {
  const origin = getSiweOrigin();
  if (!origin) {
    const response = sessionError(SIWE_ORIGIN_ERROR_STATUS);
    response.cookies.set(SESSION_COOKIE, "", { httpOnly: true, secure: true, sameSite: "lax", path: "/", expires: new Date(0), maxAge: 0 });
    return response;
  }
  if (!hasExpectedOrigin(request, origin)) return sessionError(SIWE_ORIGIN_ERROR_STATUS);

  let storageAvailable = true;
  try {
    const cookieStore = await cookies();
    const token = cookieStore.get(SESSION_COOKIE)?.value;
    if (token && SESSION_TOKEN_PATTERN.test(token)) {
      await prisma.walletSession.deleteMany({ where: { tokenHash: hashToken(token) } });
    }
  } catch {
    storageAvailable = false;
  }

  const response = storageAvailable
    ? NextResponse.json({ authenticated: false }, { headers: NO_STORE_HEADERS })
    : sessionError(503);
  response.cookies.set(SESSION_COOKIE, "", {
    httpOnly: true,
    secure: true,
    sameSite: "lax",
    path: "/",
    expires: new Date(0),
    maxAge: 0,
  });
  return response;
}
