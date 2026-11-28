/**
 * Production lounge name — change this one value to rebrand the app.
 */
export const LOUNGE_NAME = "Bella Lounge";

/** Amharic name of the lounge, shown alongside the English name. */
export const LOUNGE_NAME_AM = "ቤላ";

export const branding = {
  name: LOUNGE_NAME,
  nameAm: LOUNGE_NAME_AM,
  /** Full emblem — login page. */
  logo: "/bella-logo.png",
  /** Square app mark — sidebar (favicon lives in app/icon.png & app/favicon.ico). */
  mark: "/bella-mark.png",
  loginBackground: "/bella-background.svg",
  /** Wine — matches --primary; used for browser theme-color. */
  themeColor: "#6B1F3B",
} as const;

/** Legacy / old names replaced with the production name on receipts. */
const LEGACY_RECEIPT_NAMES = [
  "3T JUICE",
  "3T Juice",
  "kandino's kitchen",
  "Kandino's Kitchen",
  "Restaurant & Lounge",
  "Tekeze Hidat Lounge",
  "TEKEZE HIDAT MANAGEMENT SYSTEM",
  "Tekeze Hidat Management System",
  "TEKEZE HIDAT",
  "Tekeze Hidat",
] as const;

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function brandReceiptText(text: string): string {
  let result = text;
  for (const legacy of LEGACY_RECEIPT_NAMES) {
    result = result.replace(
      new RegExp(escapeRegExp(legacy), "gi"),
      LOUNGE_NAME,
    );
  }
  return result;
}

export function reportExportFilename(dateLabel: string): string {
  const slug = LOUNGE_NAME.replace(/[^a-zA-Z0-9]+/g, "-").replace(/^-|-$/g, "");
  return `${slug}-${dateLabel}-report`;
}
