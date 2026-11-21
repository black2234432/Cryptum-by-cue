import { getPlatformConfig } from "@/lib/platform-config";

type Check = { key: string; ready: boolean; detail: string };

export async function wageringReadiness(): Promise<Check[]> {
  const config = await getPlatformConfig();
  return [
    { key: "WAGERING_ENABLED", ready: process.env.WAGERING_ENABLED === "true", detail: "Activation explicite du wagering" },
    { key: "LEGAL_REVIEW_COMPLETE", ready: process.env.LEGAL_REVIEW_COMPLETE === "true", detail: "Validation juridique du lancement" },
    { key: "GEO_POLICY_CONFIGURED", ready: process.env.GEO_POLICY_CONFIGURED === "true", detail: "Politique de juridictions et source GeoIP" },
    { key: "AML_PROVIDER_CONFIGURED", ready: process.env.AML_PROVIDER_CONFIGURED === "true", detail: "Contrôles AML configurés (sans KYC)" },
    { key: "DATABASE_URL", ready: Boolean(process.env.DATABASE_URL), detail: "PostgreSQL" },
    { key: "REDIS_URL", ready: Boolean(process.env.REDIS_URL), detail: "Redis pour rate limiting, files et présence" },
    { key: "RATE_LIMIT_HASH_SECRET", ready: Boolean(process.env.RATE_LIMIT_HASH_SECRET), detail: "Pseudonymisation des sujets rate-limited" },
    { key: "ADMIN_CONFIG_TOKEN", ready: Boolean(process.env.ADMIN_CONFIG_TOKEN), detail: "Accès admin protégé aux réglages de paiement" },
    { key: "POLYGON_RPC_URL", ready: Boolean(process.env.POLYGON_RPC_URL), detail: "RPC Polygon" },
    { key: "USDC_RECIPIENT_ADDRESS", ready: config.recipientConfigured, detail: "Portefeuille destinataire configuré et valide" },
    { key: "PLATFORM_FEE_BPS", ready: Number.isInteger(config.feeBps) && config.feeBps >= 0 && config.feeBps <= 10_000, detail: "Frais admin valides" },
    { key: "CRYPTUM_CONTRACT_ADDRESS", ready: Boolean(process.env.CRYPTUM_CONTRACT_ADDRESS), detail: "Contrat Cryptum déployé et vérifié" },
    { key: "CRYPTUM_ABI_VERIFIED", ready: process.env.CRYPTUM_ABI_VERIFIED === "true", detail: "ABI vérifiée du contrat d’escrow" },
    { key: "CONTRACT_ADAPTER", ready: false, detail: "Adaptateur de transactions non implémenté sans adresse/ABI" },
    { key: "ORACLE_KMS_KEY_ID", ready: Boolean(process.env.ORACLE_KMS_KEY_ID), detail: "Clé de signature oracle protégée par KMS/HSM" },
  ];
}

export async function wageringBlockers(): Promise<string[]> {
  return (await wageringReadiness()).filter((check) => !check.ready).map((check) => check.key);
}
