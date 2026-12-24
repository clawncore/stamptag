const DEFAULT_SUPPORT_EMAIL = "support@tagstack.app";

export function supportEmail(): string {
  const value = process.env.SUPPORT_EMAIL?.trim() ?? "";
  return value || DEFAULT_SUPPORT_EMAIL;
}
