// Test mode only. The command accepts no credentials, amounts or account data.
import { checkAfriexSandbox } from "./afriex-sandbox";

async function check() {
  const args = process.argv.slice(2);
  const pair = args.length === 1 ? args[0]?.match(/^--pair=([A-Z]{3}-[A-Z]{3})$/)?.[1] : undefined;
  if (!pair) {
    console.error("Choose a test pair, for example --pair=USD-GHS.");
    process.exitCode = 1;
    return;
  }
  const result = await checkAfriexSandbox({ pair, key: process.env.RAILOR_AFRIEX_SANDBOX_KEY });
  console.log(JSON.stringify(result));
  if (!result.ok) process.exitCode = 1;
}
void check();
