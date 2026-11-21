import { isAddress } from "viem";
import { prisma } from "@/lib/prisma";
import { USDC_ADDRESS } from "@/lib/cryptum-contract";
import { DEFAULT_PLATFORM_FEE_BPS } from "@/lib/wager";

export const USDC_TOKEN_ADDRESS = USDC_ADDRESS;

export async function getPlatformConfig() {
  let recipientAddress = "";
  let recipientConfiguredByAdmin = false;
  let source: "database" | "demo-default" = "demo-default";

  if (process.env.DATABASE_URL) {
    try {
      const saved = await prisma.platformConfig.findUnique({ where: { id: "singleton" } });
      if (saved?.recipientConfiguredByAdmin) {
        recipientAddress = saved.usdcRecipientAddress ?? "";
        recipientConfiguredByAdmin = true;
        source = "database";
      }
    } catch {
      // Old database values and environment variables never enable or redirect payments.
      // Financial mutations fail closed separately when the database is unavailable.
    }
  }

  const feeBps = DEFAULT_PLATFORM_FEE_BPS;
  return {
    recipientAddress,
    recipientConfigured: recipientConfiguredByAdmin && isAddress(recipientAddress),
    feeBps,
    feePercent: (feeBps / 100).toFixed(2),
    usdcTokenAddress: USDC_TOKEN_ADDRESS,
    source,
  };
}
