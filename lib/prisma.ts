import { PrismaClient } from "@prisma/client";

const globalForPrisma = globalThis as unknown as { cryptumPrisma?: PrismaClient };

export const prisma = globalForPrisma.cryptumPrisma ?? new PrismaClient({
  log: process.env.NODE_ENV === "development" ? ["warn", "error"] : ["error"],
});

if (process.env.NODE_ENV !== "production") globalForPrisma.cryptumPrisma = prisma;
