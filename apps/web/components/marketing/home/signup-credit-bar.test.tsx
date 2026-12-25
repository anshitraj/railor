import { renderToStaticMarkup } from "react-dom/server";
import { SIGNUP_CREDIT_CENTS } from "@railor/database";
import { expect, it } from "vitest";
import { SignupCreditBar } from "./signup-credit-bar";

it("advertises the credit a new account really receives", () => {
  expect(SIGNUP_CREDIT_CENTS).toBe(200);
  const html = renderToStaticMarkup(<SignupCreditBar signedIn={false} />);
  expect(html).toContain("Join Railor and get $2 worth of credits in your wallet.");
  expect(html).toContain(">Get $2 worth of credits</span>");
});
