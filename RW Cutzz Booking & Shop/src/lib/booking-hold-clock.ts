export function holdDeadline(expiresAt: string, serverNow: string, requestStartedAt: number) {
  const duration = Date.parse(expiresAt) - Date.parse(serverNow);
  if (!Number.isFinite(duration)) throw new Error("Ongeldige reserveringsdeadline.");

  // The server sample was taken after the request started. Anchoring to request start
  // keeps a delayed response from giving the browser additional time to pay.
  return requestStartedAt + Math.max(0, duration);
}

export function holdSecondsRemaining(deadline: number, now: number) {
  return Math.max(0, Math.ceil((deadline - now) / 1000));
}
