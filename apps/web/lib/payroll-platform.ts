export const PAY_FROM = ["USD", "EUR", "GBP", "SGD", "AED", "AUD", "CAD", "CHF", "JPY", "HKD", "NZD", "SEK", "NOK", "DKK", "PLN", "SAR", "ZAR", "INR"];
export const payrollPlatforms = ["deel", "remote"] as const;
export type PayrollPlatform = (typeof payrollPlatforms)[number];
export const platformNames = { deel: "Deel", remote: "Remote" };

export type PayrollAccess = {
  allowed: boolean;
  configured: Record<PayrollPlatform, boolean>;
};
export type PayrollChoice = { key: string; label: string };
export type ImportedPay = { amount: number; currency: string; country: string | null };
export type PayrollImport =
  | { step: "authorize"; url: string }
  | { step: "entities" | "runs"; options: PayrollChoice[] }
  | { step: "currency" }
  | { step: "ready"; rows: ImportedPay[] }
  | { step: "closed" };
