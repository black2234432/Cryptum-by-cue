import assert from "node:assert/strict";
import test from "node:test";
import { registerHooks } from "node:module";
import { dirname, extname, resolve as resolvePath } from "node:path";
import { existsSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import { SIWE_ORIGIN_ERROR_STATUS, SIWE_PUBLIC_ERROR_BODY } from "../lib/siwe-public-error.ts";

const projectRoot = resolvePath(dirname(fileURLToPath(import.meta.url)), "..");

// Let Node's native TypeScript test runner resolve this app's tsconfig-style
// aliases and extensionless local imports when loading the actual route modules.
registerHooks({
  resolve(specifier, context, nextResolve) {
    let file: string | undefined;
    if (specifier === "next/server" || specifier === "next/headers") {
      file = resolvePath(projectRoot, "node_modules/next", `${specifier.slice(5)}.js`);
    } else if (specifier.startsWith("@/")) {
      file = resolvePath(projectRoot, specifier.slice(2));
    } else if (
      (specifier.startsWith("./") || specifier.startsWith("../")) &&
      context.parentURL?.startsWith(pathToFileURL(`${projectRoot}/`).href) &&
      !context.parentURL.includes("/node_modules/")
    ) {
      file = resolvePath(dirname(fileURLToPath(context.parentURL)), specifier);
    }

    if (!file) return nextResolve(specifier, context);
    if (!extname(file)) {
      for (const extension of [".ts", ".js"]) {
        if (existsSync(file + extension)) {
          file += extension;
          break;
        }
      }
    }
    return nextResolve(pathToFileURL(file).href, context);
  },
});

const [{ POST: challenge }, { POST: verify }, { DELETE: logout }] = await Promise.all([
  import("../app/api/auth/siwe/challenge/route.ts"),
  import("../app/api/auth/siwe/verify/route.ts"),
  import("../app/api/auth/session/route.ts"),
]);

type RouteHandler = (request: Request) => Promise<Response>;

const routeCases: Array<{ name: string; path: string; handler: RouteHandler }> = [
  {
    name: "challenge",
    path: "/api/auth/siwe/challenge",
    handler: challenge,
  },
  {
    name: "verify",
    path: "/api/auth/siwe/verify",
    handler: verify,
  },
  {
    name: "logout",
    path: "/api/auth/session",
    handler: logout,
  },
];

async function withEnvironment(
  values: Record<string, string | undefined>,
  run: () => Promise<void>,
): Promise<void> {
  const previous = Object.fromEntries(Object.keys(values).map((key) => [key, process.env[key]]));
  for (const [key, value] of Object.entries(values)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  try {
    await run();
  } finally {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
}

function makeRequest(path: string, origin: string, isLogout: boolean): Request {
  if (isLogout) {
    return new Request(`https://service.internal${path}`, {
      method: "DELETE",
      headers: {
        origin,
        cookie: `cryptum_session=${"a".repeat(43)}`,
      },
    });
  }
  return new Request(`https://service.internal${path}`, {
    method: "POST",
    headers: {
      origin,
      "content-type": "application/json",
    },
    // The origin guard must reject before body parsing or any persistent work.
    body: "not-json",
  });
}

async function assertGenericOriginFailure(response: Response, route: string): Promise<void> {
  assert.equal(response.status, SIWE_ORIGIN_ERROR_STATUS, `${route} must fail closed with 503`);
  assert.deepEqual(await response.json(), {
    ...SIWE_PUBLIC_ERROR_BODY,
    ...(route === "logout" ? { authenticated: false } : {}),
  });
  assert.equal(response.headers.get("cache-control"), "no-store, max-age=0");
  assert.equal(response.headers.get("pragma"), "no-cache");
}

test("les handlers SIWE refusent toute requête si APP_ORIGIN manque ou si Origin ne correspond pas", async (t) => {
  const originCases = [
    {
      name: "APP_ORIGIN absent",
      environment: { APP_ORIGIN: undefined },
      incomingOrigin: "https://attacker.example",
    },
    {
      name: "Origin incorrecte",
      environment: { APP_ORIGIN: "https://cryptum.example" },
      incomingOrigin: "https://attacker.example",
    },
  ];

  for (const originCase of originCases) {
    await t.test(originCase.name, async () => {
      await withEnvironment(
        {
          NODE_ENV: "test",
          REDIS_URL: undefined,
          RATE_LIMIT_HASH_SECRET: undefined,
          ...originCase.environment,
        },
        async () => {
          for (const route of routeCases) {
            const response = await route.handler(
              makeRequest(route.path, originCase.incomingOrigin, route.name === "logout"),
            );
            await assertGenericOriginFailure(response, route.name);

            if (route.name === "logout" && originCase.environment.APP_ORIGIN === undefined) {
              assert.match(response.headers.get("set-cookie") ?? "", /^cryptum_session=;/);
            }
            if (route.name === "logout" && originCase.environment.APP_ORIGIN !== undefined) {
              // A mismatched Origin must not trigger the logout side effect.
              assert.equal(response.headers.get("set-cookie"), null);
            }
          }
        },
      );
    });
  }
});
