const DEFAULT_SUPPORT_EMAIL = "support@stocktag.app";

export function supportEmail(): string {
  const value = process.env.SUPPORT_EMAIL?.trim() ?? "";
  return value || DEFAULT_SUPPORT_EMAIL;
}
