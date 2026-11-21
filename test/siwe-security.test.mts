import assert from "node:assert/strict";
import test from "node:test";
import { getSiweOrigin, hasExpectedOrigin } from "../lib/siwe-origin.ts";
import {
  SIWE_ORIGIN_ERROR_STATUS,
  SIWE_PUBLIC_ERROR_BODY,
  siweOriginErrorResponse,
  siwePublicErrorResponse,
} from "../lib/siwe-public-error.ts";

function withEnvironment(values: Record<string, string | undefined>, run: () => void): void {
  const previous = Object.fromEntries(Object.keys(values).map((key) => [key, process.env[key]]));
  for (const [key, value] of Object.entries(values)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  try {
    run();
  } finally {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
}

test("APP_ORIGIN absent en staging échoue fermé, même si une Origin est fournie", () => {
  withEnvironment({ APP_ORIGIN: undefined, NODE_ENV: "production" }, () => {
    const incoming = new Request("https://service.internal/api/auth/siwe/challenge", {
      headers: { origin: "https://attacker.example" },
    });
    assert.equal(getSiweOrigin(), null);
    assert.equal(incoming.headers.get("origin"), "https://attacker.example");
  });
});

test("APP_ORIGIN absent en preview/dev échoue fermé malgré une Origin reçue", () => {
  withEnvironment({ APP_ORIGIN: undefined, NODE_ENV: "development", VERCEL_ENV: "preview" }, () => {
    const incoming = new Request("https://preview.internal/api/auth/siwe/challenge", {
      headers: { origin: "https://attacker.example" },
    });
    assert.equal(getSiweOrigin(), null);
    assert.equal(incoming.headers.get("origin"), "https://attacker.example");
  });
});

test("l’origine reçue ne remplace jamais l’origine canonique configurée", () => {
  withEnvironment({ APP_ORIGIN: "https://cryptum.example", NODE_ENV: "production" }, () => {
    const canonical = getSiweOrigin();
    assert.ok(canonical);
    assert.equal(canonical.origin, "https://cryptum.example");

    const forgedRequest = new Request("https://service.internal/api/auth/siwe/verify", {
      headers: { origin: "https://attacker.example" },
    });
    assert.equal(hasExpectedOrigin(forgedRequest, canonical), false);

    const expectedRequest = new Request("https://service.internal/api/auth/siwe/verify", {
      headers: { origin: "https://cryptum.example" },
    });
    assert.equal(hasExpectedOrigin(expectedRequest, canonical), true);
  });
});

test("APP_ORIGIN invalide ou HTTP en production échoue fermé", () => {
  withEnvironment({ APP_ORIGIN: "https://cryptum.example/path", NODE_ENV: "production" }, () => {
    assert.equal(getSiweOrigin(), null);
  });
  withEnvironment({ APP_ORIGIN: "http://cryptum.example", NODE_ENV: "production" }, () => {
    assert.equal(getSiweOrigin(), null);
  });
});

test("les erreurs publiques SIWE gardent le même corps générique", async () => {
  const badRequest = siwePublicErrorResponse(400);
  const unavailable = siwePublicErrorResponse(503);
  assert.equal(badRequest.status, 400);
  assert.equal(unavailable.status, 503);
  assert.deepEqual(await badRequest.json(), SIWE_PUBLIC_ERROR_BODY);
  assert.deepEqual(await unavailable.json(), SIWE_PUBLIC_ERROR_BODY);
  assert.equal(badRequest.headers.get("cache-control"), "no-store, max-age=0");
  assert.equal(unavailable.headers.get("pragma"), "no-cache");
});

test("origine canonique absente et Origin incorrecte ont un statut et corps identiques", async () => {
  const missingOrigin = siweOriginErrorResponse();
  const mismatchedOrigin = siweOriginErrorResponse();
  assert.equal(SIWE_ORIGIN_ERROR_STATUS, 503);
  assert.equal(missingOrigin.status, mismatchedOrigin.status);
  assert.deepEqual(await missingOrigin.json(), await mismatchedOrigin.json());
});

test("les statuts d’échec SIWE et de rate-limit restent distincts", () => {
  assert.equal(siwePublicErrorResponse(401).status, 401);
  assert.equal(siwePublicErrorResponse(429).status, 429);
});
