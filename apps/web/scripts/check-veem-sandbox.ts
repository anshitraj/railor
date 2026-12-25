// See docs/quote-coverage.md. No credentials or customer inputs on the command line.
import { checkVeemSandbox } from "./veem-sandbox";

async function check() {
  const args = process.argv.slice(2);
  if (args.length > 1 || (args.length === 1 && !/^--to=[A-Z]{3}$/.test(args[0]!))) {
    console.error("Use no arguments for the full sandbox sample or --to=EUR for one currency.");
    process.exitCode = 1;
    return;
  }
  const result = await checkVeemSandbox({
    account: process.env.RAILOR_VEEM_SANDBOX_ACCOUNT_ID,
    token: process.env.RAILOR_VEEM_SANDBOX_TOKEN,
    to: args[0]?.slice(5),
  });
  console.log(JSON.stringify(result));
  if (!result.ok) process.exitCode = 1;
}
void check();
