-- CreateEnum
CREATE TYPE "MatchStatus" AS ENUM ('OPEN', 'ACCEPTED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED', 'DISPUTED');

-- CreateEnum
CREATE TYPE "AmlStatus" AS ENUM ('UNSCREENED', 'CLEAR', 'REVIEW', 'BLOCKED');

-- CreateTable
CREATE TABLE "User" (
    "id" TEXT NOT NULL,
    "walletAddress" TEXT,
    "displayName" TEXT NOT NULL,
    "elo" INTEGER NOT NULL DEFAULT 1200,
    "amlStatus" "AmlStatus" NOT NULL DEFAULT 'UNSCREENED',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ChessMatch" (
    "id" TEXT NOT NULL,
    "whitePlayerId" TEXT NOT NULL,
    "blackPlayerId" TEXT,
    "status" "MatchStatus" NOT NULL DEFAULT 'OPEN',
    "timeControl" TEXT NOT NULL,
    "initialFen" TEXT NOT NULL DEFAULT 'startpos',
    "currentFen" TEXT NOT NULL DEFAULT 'startpos',
    "stakeAtomic" BIGINT NOT NULL,
    "totalPotAtomic" BIGINT NOT NULL,
    "feeAtomic" BIGINT NOT NULL,
    "winnerPayoutAtomic" BIGINT NOT NULL,
    "feeBps" INTEGER NOT NULL DEFAULT 150,
    "chainId" INTEGER NOT NULL DEFAULT 137,
    "contractMatchId" TEXT,
    "result" TEXT,
    "winnerId" TEXT,
    "idempotencyKey" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ChessMatch_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ChessPly" (
    "id" TEXT NOT NULL,
    "matchId" TEXT NOT NULL,
    "ply" INTEGER NOT NULL,
    "san" TEXT NOT NULL,
    "fen" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ChessPly_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WagerTransaction" (
    "id" TEXT NOT NULL,
    "matchId" TEXT NOT NULL,
    "operation" TEXT NOT NULL,
    "actorAddress" TEXT NOT NULL,
    "amountAtomic" BIGINT,
    "txHash" TEXT,
    "status" TEXT NOT NULL,
    "idempotencyKey" TEXT NOT NULL,
    "confirmations" INTEGER NOT NULL DEFAULT 0,
    "lastErrorCode" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "WagerTransaction_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "IdempotencyRecord" (
    "key" TEXT NOT NULL,
    "actorHash" TEXT NOT NULL,
    "operation" TEXT NOT NULL,
    "payloadHash" TEXT NOT NULL,
    "responseJson" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "IdempotencyRecord_pkey" PRIMARY KEY ("key")
);

-- CreateTable
CREATE TABLE "GeoDecision" (
    "id" TEXT NOT NULL,
    "sessionHash" TEXT NOT NULL,
    "countryCode" TEXT NOT NULL,
    "allowed" BOOLEAN NOT NULL,
    "provider" TEXT NOT NULL,
    "reasonCode" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "GeoDecision_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AmlScreening" (
    "id" TEXT NOT NULL,
    "walletHash" TEXT NOT NULL,
    "status" "AmlStatus" NOT NULL,
    "provider" TEXT NOT NULL,
    "riskScore" INTEGER,
    "reasonCode" TEXT,
    "screenedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AmlScreening_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OracleSignature" (
    "id" TEXT NOT NULL,
    "matchId" TEXT NOT NULL,
    "domainChainId" INTEGER NOT NULL,
    "messageHash" TEXT NOT NULL,
    "signatureRef" TEXT NOT NULL,
    "signerKeyId" TEXT NOT NULL,
    "issuedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "consumedAt" TIMESTAMP(3),

    CONSTRAINT "OracleSignature_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ChainEvent" (
    "id" TEXT NOT NULL,
    "matchId" TEXT,
    "txHash" TEXT NOT NULL,
    "logIndex" INTEGER NOT NULL,
    "blockNumber" BIGINT NOT NULL,
    "eventName" TEXT NOT NULL,
    "payload" JSONB NOT NULL,
    "processedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ChainEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AuditLog" (
    "id" TEXT NOT NULL,
    "actorId" TEXT,
    "action" TEXT NOT NULL,
    "targetType" TEXT NOT NULL,
    "targetId" TEXT,
    "requestId" TEXT,
    "ipHash" TEXT,
    "metadata" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AuditLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PlatformConfig" (
    "id" TEXT NOT NULL DEFAULT 'singleton',
    "usdcRecipientAddress" TEXT,
    "platformFeeBps" INTEGER NOT NULL DEFAULT 150,
    "updatedByHash" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PlatformConfig_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "User_walletAddress_key" ON "User"("walletAddress");

-- CreateIndex
CREATE UNIQUE INDEX "User_displayName_key" ON "User"("displayName");

-- CreateIndex
CREATE INDEX "User_elo_idx" ON "User"("elo");

-- CreateIndex
CREATE INDEX "User_amlStatus_idx" ON "User"("amlStatus");

-- CreateIndex
CREATE UNIQUE INDEX "ChessMatch_contractMatchId_key" ON "ChessMatch"("contractMatchId");

-- CreateIndex
CREATE UNIQUE INDEX "ChessMatch_idempotencyKey_key" ON "ChessMatch"("idempotencyKey");

-- CreateIndex
CREATE INDEX "ChessMatch_status_createdAt_idx" ON "ChessMatch"("status", "createdAt");

-- CreateIndex
CREATE INDEX "ChessMatch_whitePlayerId_createdAt_idx" ON "ChessMatch"("whitePlayerId", "createdAt");

-- CreateIndex
CREATE INDEX "ChessMatch_blackPlayerId_createdAt_idx" ON "ChessMatch"("blackPlayerId", "createdAt");

-- CreateIndex
CREATE INDEX "ChessPly_matchId_createdAt_idx" ON "ChessPly"("matchId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "ChessPly_matchId_ply_key" ON "ChessPly"("matchId", "ply");

-- CreateIndex
CREATE UNIQUE INDEX "WagerTransaction_txHash_key" ON "WagerTransaction"("txHash");

-- CreateIndex
CREATE UNIQUE INDEX "WagerTransaction_idempotencyKey_key" ON "WagerTransaction"("idempotencyKey");

-- CreateIndex
CREATE INDEX "WagerTransaction_matchId_operation_status_idx" ON "WagerTransaction"("matchId", "operation", "status");

-- CreateIndex
CREATE INDEX "IdempotencyRecord_expiresAt_idx" ON "IdempotencyRecord"("expiresAt");

-- CreateIndex
CREATE INDEX "IdempotencyRecord_actorHash_operation_idx" ON "IdempotencyRecord"("actorHash", "operation");

-- CreateIndex
CREATE INDEX "GeoDecision_sessionHash_createdAt_idx" ON "GeoDecision"("sessionHash", "createdAt");

-- CreateIndex
CREATE INDEX "GeoDecision_countryCode_allowed_idx" ON "GeoDecision"("countryCode", "allowed");

-- CreateIndex
CREATE INDEX "AmlScreening_walletHash_screenedAt_idx" ON "AmlScreening"("walletHash", "screenedAt");

-- CreateIndex
CREATE INDEX "AmlScreening_status_screenedAt_idx" ON "AmlScreening"("status", "screenedAt");

-- CreateIndex
CREATE UNIQUE INDEX "OracleSignature_matchId_key" ON "OracleSignature"("matchId");

-- CreateIndex
CREATE INDEX "OracleSignature_expiresAt_consumedAt_idx" ON "OracleSignature"("expiresAt", "consumedAt");

-- CreateIndex
CREATE INDEX "ChainEvent_blockNumber_processedAt_idx" ON "ChainEvent"("blockNumber", "processedAt");

-- CreateIndex
CREATE UNIQUE INDEX "ChainEvent_txHash_logIndex_key" ON "ChainEvent"("txHash", "logIndex");

-- CreateIndex
CREATE INDEX "AuditLog_actorId_createdAt_idx" ON "AuditLog"("actorId", "createdAt");

-- CreateIndex
CREATE INDEX "AuditLog_action_createdAt_idx" ON "AuditLog"("action", "createdAt");

-- AddForeignKey
ALTER TABLE "ChessMatch" ADD CONSTRAINT "ChessMatch_whitePlayerId_fkey" FOREIGN KEY ("whitePlayerId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ChessMatch" ADD CONSTRAINT "ChessMatch_blackPlayerId_fkey" FOREIGN KEY ("blackPlayerId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ChessPly" ADD CONSTRAINT "ChessPly_matchId_fkey" FOREIGN KEY ("matchId") REFERENCES "ChessMatch"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WagerTransaction" ADD CONSTRAINT "WagerTransaction_matchId_fkey" FOREIGN KEY ("matchId") REFERENCES "ChessMatch"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ChainEvent" ADD CONSTRAINT "ChainEvent_matchId_fkey" FOREIGN KEY ("matchId") REFERENCES "ChessMatch"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AuditLog" ADD CONSTRAINT "AuditLog_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

