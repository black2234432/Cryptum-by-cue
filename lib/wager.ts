export const USDC_DECIMALS = 6;
export const DEFAULT_PLATFORM_FEE_BPS = 150;
export const PLATFORM_FEE_DENOMINATOR = BigInt(10_000);
const USDC_SCALE = BigInt(10) ** BigInt(USDC_DECIMALS);

export function parseUsdc(value: string): bigint {
  if (!/^\d{1,8}(?:\.\d{1,6})?$/.test(value)) {
    throw new Error("La mise doit être un montant USDC positif avec au plus 6 décimales.");
  }
  const [whole, fraction = ""] = value.split(".");
  const amount = BigInt(whole) * USDC_SCALE + BigInt(fraction.padEnd(USDC_DECIMALS, "0"));
  if (amount <= BigInt(0)) throw new Error("La mise doit être supérieure à zéro.");
  return amount;
}

export function formatUsdc(amount: bigint): string {
  const whole = amount / USDC_SCALE;
  const fractional = (amount % USDC_SCALE).toString().padStart(USDC_DECIMALS, "0");
  const trimmedFraction = fractional.replace(/0+$/, "");
  const displayedFraction = trimmedFraction.length <= 2 ? fractional.slice(0, 2) : trimmedFraction;
  return `${whole}.${displayedFraction}`;
}

export function quoteEqualStake(stake: string, feeBps = DEFAULT_PLATFORM_FEE_BPS) {
  if (!Number.isInteger(feeBps) || feeBps < 0 || feeBps > 10_000) {
    throw new Error("Le taux de frais configuré est invalide.");
  }
  const eachStake = parseUsdc(stake);
  const pot = eachStake * BigInt(2);
  // Integer arithmetic in USDC's 6-decimal smallest unit; 150 bps = 1.5%.
  const fee = (pot * BigInt(feeBps)) / PLATFORM_FEE_DENOMINATOR;
  const winnerPayout = pot - fee;
  return {
    stakePerPlayerAtomic: eachStake.toString(),
    totalPotAtomic: pot.toString(),
    platformFeeAtomic: fee.toString(),
    winnerPayoutAtomic: winnerPayout.toString(),
    stakePerPlayerUsdc: formatUsdc(eachStake),
    totalPotUsdc: formatUsdc(pot),
    platformFeeUsdc: formatUsdc(fee),
    winnerPayoutUsdc: formatUsdc(winnerPayout),
    feeBps,
    feeNumerator: String(feeBps),
    feeDenominator: PLATFORM_FEE_DENOMINATOR.toString(),
    feePercent: (feeBps / 100).toFixed(2),
  };
}
