// Bank Negara Malaysia publishes prices as ringgit per one foreign unit.
// XDR has no two-way price and isn't a transfer currency.
const reference = "USD EUR JPY GBP SGD AUD CAD CNY CHF THB IDR VND KHR MMK PHP BND KRW HKD TWD INR PKR NPR SAR AED EGP NZD".split(" ");
const counter = "USD EUR JPY GBP SGD AUD CAD".split(" ");
export const ringgitTimes = ["1700", "1200", "1130", "0900"] as const;
export type RinggitTime = (typeof ringgitTimes)[number];
export function ringgitSupported(currency: string, time?: RinggitTime) {
  return (time === "1130" ? counter : reference).includes(currency);
}

export type RinggitObservation = {
  date: string;
  time: RinggitTime;
  buying: number;
  selling: number;
  middle: number | null;
};
