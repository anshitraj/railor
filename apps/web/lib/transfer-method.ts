export const knownRails = ["Bank", "UPI", "Debit card", "Credit card", "Card", "Wallet", "Cash", "Balance"] as const;
export type Rail = typeof knownRails[number] | "Unknown";

export function rail(raw:string|undefined):Rail {
  const key=raw?.toLowerCase().trim().replace(/[_-]+/g," ").replace(/\s+/g," ");
  switch (key) {
    case "bank": case "ach": case "bank transfer": case "bank account": case "bank deposit":
    case "sepa": case "faster payments": case "aani": case "local bank transfer": case "beftn":
    case "slips": case "zengin": case "bi fast": case "spei": case "pix": case "pesalink":
    case "direct to bank": case "us bank account": case "us bank account (ach)": return "Bank";
    case "upi": case "upi deposit": return "UPI";
    case "debit": case "debit card": case "debit card deposit": return "Debit card";
    case "credit": case "credit card": return "Credit card";
    case "card": return "Card";
    case "mobile money": case "mobile wallet": return "Wallet";
    case "cash pickup": case "cash": return "Cash";
    case "balance": case "paypal balance": return "Balance";
    default: return "Unknown";
  }
}
