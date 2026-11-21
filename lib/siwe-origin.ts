function parseOrigin(value: string): URL | null {
  try {
    const url = new URL(value);
    if (
      !["https:", "http:"].includes(url.protocol) ||
      url.username ||
      url.password ||
      url.pathname !== "/" ||
      url.search ||
      url.hash ||
      url.origin !== value.replace(/\/$/, "")
    ) {
      return null;
    }
    return url;
  } catch {
    return null;
  }
}

/** Resolve the server-configured canonical origin; never derive SIWE domains from request headers. */
export function getSiweOrigin(): URL | null {
  const configured = process.env.APP_ORIGIN;
  if (!configured) return null;

  const origin = parseOrigin(configured);
  if (!origin) return null;
  if (process.env.NODE_ENV === "production" && origin.protocol !== "https:") return null;
  return origin;
}

export function hasExpectedOrigin(request: Request, origin: URL): boolean {
  return request.headers.get("origin") === origin.origin;
}
