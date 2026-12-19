// https://support.taptapsend.com/en/receiving-countries/how-can-i-send-money-to-india
export function taptapIndiaPayout(amount?: number | null) {
  if (amount == null || amount <= 200_000) return "bankOrUpi";
  return amount <= 500_000 ? "local_bank" : null;
}
