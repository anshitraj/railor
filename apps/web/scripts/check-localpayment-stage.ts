// See docs/quote-coverage.md. Stage credentials arrive only through the environment.
import { checkLocalpaymentStage, stageCurrency } from "./localpayment-stage";

async function check() {
  const args = process.argv.slice(2);
  const to = args[0]?.match(/^--to=([A-Z]{3})$/)?.[1];
  if (args.length !== 1 || !stageCurrency(to)) {
    console.error("Choose one Stage currency using --to=COP, --to=DOP, --to=BRL or --to=MXN.");
    process.exitCode = 1;
    return;
  }
  const result = await checkLocalpaymentStage({
    to, token: process.env.RAILOR_LOCALPAYMENT_STAGE_TOKEN,
    sourceAccount: process.env.RAILOR_LOCALPAYMENT_STAGE_USD_ACCOUNT,
    quoteAccount: process.env["RAILOR_LOCALPAYMENT_STAGE_" + to + "_ACCOUNT"],
  });
  console.log(JSON.stringify(result));
  if (!result.ok) process.exitCode = 1;
}
void check();
