type MailAction = "preview" | "test" | "send";

export function adminMailAction(input: unknown, kind: "broadcast" | "invoice"): MailAction | null {
  if (!input || typeof input !== "object" || Array.isArray(input)) return null;
  const { action, preview, test_send, confirm_send } = input as Record<string, unknown>;
  if (action !== undefined) {
    if (preview !== undefined || test_send !== undefined) return null;
    if (action === "send") return confirm_send === true ? "send" : null;
    if (confirm_send !== undefined) return null;
    if (action === "preview") return "preview";
    if (action === "preview_monthly_invoice" && kind === "invoice") return "preview";
    if (action === "test" && kind === "broadcast") return "test";
    return null;
  }
  if (confirm_send !== undefined) return null;
  if (preview === true && test_send === undefined) return "preview";
  if (test_send === true && preview === undefined && kind === "broadcast") return "test";
  return null;
}
