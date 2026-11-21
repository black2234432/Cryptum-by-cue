-- Store only hashed one-time SIWE nonces and the exact challenged message digest.
CREATE TABLE "SiweNonce" (
    "nonceHash" TEXT NOT NULL,
    "walletAddress" TEXT NOT NULL,
    "messageHash" TEXT NOT NULL,
    "issuedAt" TIMESTAMP(3) NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "consumedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SiweNonce_pkey" PRIMARY KEY ("nonceHash")
);

CREATE INDEX "SiweNonce_expiresAt_consumedAt_idx" ON "SiweNonce"("expiresAt", "consumedAt");
CREATE INDEX "SiweNonce_walletAddress_createdAt_idx" ON "SiweNonce"("walletAddress", "createdAt");

-- The browser receives the random token; PostgreSQL stores only its SHA-256 digest.
CREATE TABLE "WalletSession" (
    "id" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "walletAddress" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "WalletSession_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "WalletSession_tokenHash_key" ON "WalletSession"("tokenHash");
CREATE INDEX "WalletSession_expiresAt_idx" ON "WalletSession"("expiresAt");
CREATE INDEX "WalletSession_walletAddress_createdAt_idx" ON "WalletSession"("walletAddress", "createdAt");
