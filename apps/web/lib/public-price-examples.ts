// Only the transfer inputs are static. Follow the link or call the tool for the current result.
function businessExample(currency: string, country: string, destination: string) {
  const query = new URLSearchParams({
    from: "USD", to: currency, country: "US", destinationCountry: country, amount: "1000",
    profile: "business", direction: "send", purpose: "services", market: "1", provider: "wise",
  });
  return {
    href: "/prices?" + query,
    label: `Check Wise for a $1,000 business payment to ${destination} (${currency})`,
    note: "Review the estimated payout, source and eligibility before sending.",
  };
}

export const wiseBusinessGermany = businessExample("EUR", "DE", "Germany");
export const wiseBusinessIndia = businessExample("INR", "IN", "India");
export const personalIndia = {
  href: "/prices?from=USD&to=INR&amount=1000&destinationCountry=IN&direction=send&profile=personal&country=US&purpose=personal&market=1",
  label: "Compare providers for a $1,000 personal transfer to India (INR)",
};
