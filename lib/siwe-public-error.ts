export const SIWE_PUBLIC_ERROR_BODY = Object.freeze({
  error: "SIWE_AUTH_FAILED",
  message: "La connexion du wallet n’a pas pu aboutir. Veuillez réessayer.",
});

export const SIWE_ORIGIN_ERROR_STATUS = 503;

export function siwePublicErrorResponse(status: number): Response {
  return Response.json(
    { ...SIWE_PUBLIC_ERROR_BODY },
    {
      status,
      headers: {
        "Cache-Control": "no-store, max-age=0",
        Pragma: "no-cache",
      },
    },
  );
}

export function siweOriginErrorResponse(): Response {
  return siwePublicErrorResponse(SIWE_ORIGIN_ERROR_STATUS);
}
