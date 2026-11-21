import Redis from "ioredis";
import { RateLimiterRedis, RateLimiterRes } from "rate-limiter-flexible";

type Action = "create-match" | "accept-match" | "withdraw" | "oracle-signature" | "admin-config" | "siwe-challenge" | "siwe-verify";
const policies: Record<Action, { points: number; duration: number; blockDuration: number }> = {
  "create-match": { points: 6, duration: 60, blockDuration: 60 },
  "accept-match": { points: 12, duration: 60, blockDuration: 60 },
  withdraw: { points: 3, duration: 60, blockDuration: 300 },
  "oracle-signature": { points: 20, duration: 60, blockDuration: 120 },
  "admin-config": { points: 12, duration: 60, blockDuration: 120 },
  "siwe-challenge": { points: 12, duration: 60, blockDuration: 120 },
  "siwe-verify": { points: 12, duration: 60, blockDuration: 120 },
};

let redisClient: Redis | undefined;
let redisReadyPromise: Promise<void> | undefined;
const limiters = new Map<Action, RateLimiterRedis>();

function getRedisClient() {
  if (!process.env.REDIS_URL) throw new Error("RATE_LIMIT_STORE_UNAVAILABLE");
  if (!redisClient) {
    redisClient = new Redis(process.env.REDIS_URL, {
      lazyConnect: true,
      enableOfflineQueue: false,
      maxRetriesPerRequest: 1,
      connectTimeout: 1500,
    });
  }
  return redisClient;
}

async function ensureRedisReady(client: Redis) {
  if (client.status === "ready") return;
  if (!redisReadyPromise) {
    redisReadyPromise = new Promise<void>((resolve, reject) => {
      const timeout = setTimeout(() => finish(new Error("RATE_LIMIT_STORE_UNAVAILABLE")), 2500);
      const cleanup = () => {
        clearTimeout(timeout);
        client.removeListener("ready", onReady);
        client.removeListener("end", onEnd);
      };
      const finish = (error?: Error) => {
        cleanup();
        if (error) reject(error);
        else resolve();
      };
      const onReady = () => finish();
      const onEnd = () => finish(new Error("RATE_LIMIT_STORE_UNAVAILABLE"));
      client.once("ready", onReady);
      client.once("end", onEnd);
      if (client.status === "wait") {
        client.connect().catch(() => finish(new Error("RATE_LIMIT_STORE_UNAVAILABLE")));
      } else if (client.status === "end") {
        finish(new Error("RATE_LIMIT_STORE_UNAVAILABLE"));
      }
    }).finally(() => { redisReadyPromise = undefined; });
  }
  await redisReadyPromise;
}

function getLimiter(action: Action, storeClient: Redis) {
  let limiter = limiters.get(action);
  if (!limiter) {
    limiter = new RateLimiterRedis({
      storeClient,
      keyPrefix: `cryptum:limit:${action}`,
      ...policies[action],
    });
    limiters.set(action, limiter);
  }
  return limiter;
}

export async function enforceRateLimit(action: Action, pseudonymousSubject: string) {
  try {
    const client = getRedisClient();
    await ensureRedisReady(client);
    await getLimiter(action, client).consume(pseudonymousSubject);
  } catch (error) {
    if (error instanceof RateLimiterRes) {
      const limited = new Error("RATE_LIMITED");
      Object.assign(limited, { retryAfterMs: error.msBeforeNext });
      throw limited;
    }
    throw new Error("RATE_LIMIT_STORE_UNAVAILABLE");
  }
}
