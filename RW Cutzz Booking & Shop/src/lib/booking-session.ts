export function storedBookingToken(bookingId: string): string | undefined {
  try {
    return sessionStorage.getItem("rwcutzz.booking." + bookingId) ?? undefined;
  } catch {
    return undefined;
  }
}
