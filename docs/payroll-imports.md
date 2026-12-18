# Payroll imports

Payroll Pricing supports one-time imports from Deel Global Payroll and Remote. Spreadsheet uploads, payslips and the example work independently. Enable each provider separately for approved business workspaces. Owners and admins can authorize an import. The shared demo cannot connect.

## Register Railor with the providers

For the public site at `https://www.railor.xyz`, use the following registration details. Confirm the callback routes are deployed on that origin before testing consent.

**Deel** — Sign in to [Deel](https://app.deel.com/) with organization admin access. Open Organization settings → Developer → Apps → Create app. Choose **Integration, acting as the organization**. Check the [organization verification requirement](https://developer.deel.com/api/oauth) before authorizing. Use these fields.

- App name — Railor Payroll Pricing
- Developer — Railor
- Website — `https://www.railor.xyz`
- Redirect URL — `https://www.railor.xyz/api/payroll/connect/deel`
- Description — Import net pay from a completed payroll run to compare international transfer fees and exchange rates. Railor only reads payroll data and never initiates payments.

Save the one-time secret directly in the server secret manager. Confirm access for other organizations with Deel before rollout. [Deel's publishing guide](https://developer.deel.com/api/partners/publishing-to-app-store) covers testing and review.

**Remote** — Use the [integration partner form](https://remote.com/partners/build-remote-integration) to request company-scoped OAuth credentials. Suggested request text follows.

> Railor (https://www.railor.xyz) helps finance teams compare international transfer costs. We want existing Remote customers to authorize a one-time, read-only import of net pay from a completed pay run. Please provision an OAuth authorization code client with payroll_run:read for listing runs and reading employee details. Please register https://www.railor.xyz/api/payroll/connect/remote as the production redirect URI and confirm the sandbox and production onboarding steps.

## Configure the server

Set `APP_ORIGIN` to the public HTTPS origin that serves the payroll screen. Keep the existing `CREDENTIALS_ENCRYPTION_KEY` (32 bytes encoded as base64). Never replace a deployed key for this setup. Store provider secrets in the server's secret manager. Keep them out of browser variables, source control and logs.

| Provider | Server variables | Registered redirect URI | Read scopes |
| --- | --- | --- | --- |
| [Deel OAuth](https://developer.deel.com/api/oauth) | `DEEL_CLIENT_ID`, `DEEL_CLIENT_SECRET` | `<APP_ORIGIN>/api/payroll/connect/deel` | `global-payroll:read organizations:read accounting:read` |
| [Remote partner OAuth](https://developer.remote.com/docs/authorization-code-flow) | `REMOTE_CLIENT_ID`, `REMOTE_CLIENT_SECRET` | `<APP_ORIGIN>/api/payroll/connect/remote` | `payroll_run:read` |

Use exact callback URLs without trailing slashes. Register the Deel app for external company access. Remote registers the callback for its partner clients. Set `REMOTE_SANDBOX=true` only with Remote sandbox credentials. Restart the web service after changing configuration. Redact callback query strings, cookies, authorization headers and payroll bodies from any proxy or monitoring logs.

## Import behavior

- Deel lists [legal entities](https://developer.deel.com/api/endpoints/legal-entities/get-legal-entities) with Global Payroll enabled, then closed [payroll events](https://developer.deel.com/api/endpoints/reports/get-gp-legal-entity-reports). Railor reads the current net amount from the [gross-to-net report](https://developer.deel.com/api/endpoints/reports/get-gp-report-gross-to-net). Only confirm an omitted currency when the whole report uses one known currency.
- Remote lists regular and one-off [payroll runs](https://developer.remote.com/reference/get_v1_payroll-runs) with completed or finalized status. [Employee details](https://developer.remote.com/reference/get_v1_payroll-runs_payroll_run_id_employee-details) provide net pay in cents.
- The country comes from the entity or pay run. Verify that it matches the payout destination. For other destinations, mixed missing currencies, unsupported columns or runs over 50 payouts, upload corrected sheets of up to 50 rows.
- Provider responses are processed in memory. The comparison receives numbered rows, net amounts, currencies and countries. No payroll report or refresh token is saved by the connector. The access token is encrypted in an HTTP-only, secure, path-scoped cookie tied to the current login and workspace. It expires within 15 minutes and is cleared on successful import or cancellation. To revoke the underlying grant, use the provider's app settings.
- A comparison does not send money or change a pay run. If the provider handles disbursement, the employer may have no choice of payment route.

## Verification

Run `pnpm --filter @railor/web exec vitest run payroll` and `pnpm --filter @railor/web exec tsc --noEmit`. For registered apps, verify consent, cancellation and the return to Payroll Pricing with a designated test company and synthetic records. Confirm the net pay, currency, country and row count before pricing. Check that starting over requires a new authorization and that uploads still work with each connector disabled.
