# Rate-target alerts on Telegram and WhatsApp

A Personal (or higher) workspace can have its rate target sent to Telegram or
WhatsApp as well as email. Each app appears on the site only once its keys are
set, so you can switch on Telegram first and WhatsApp later.

Telegram is free. Each WhatsApp alert costs $0.01 from the workspace wallet
(`whatsapp_alert` in `apps/web/lib/wallet.ts`). It is sent only when the wallet
covers it, and charged only once Meta accepts the message.

Alerts are checked by the daily `rate-alerts` job (02:30 UTC, 08:00 in India).

## Database

Connections live in the `message_channels` table (migration
`0045_message_channels`), applied to the production database on 8 December 2026.

## Telegram (free, about 5 minutes)

1. In Telegram, message **@BotFather**, send `/newbot`, follow the two questions,
   and copy the token it gives you.
2. Google Cloud console → Secret Manager → **Create secret**, name it
   `railor-web-TELEGRAM_BOT_TOKEN`, paste the token.
3. Cloud Run → `railor-web` → **Edit & deploy new revision** → Variables &
   secrets → **Reference a secret**: environment variable `TELEGRAM_BOT_TOKEN`,
   that secret, latest version. Deploy.

Nothing else: the first time someone presses **Connect Telegram**, Railor points
the bot at `/api/webhooks/telegram`.

## WhatsApp (paid per message, needs Meta's approval)

1. [developers.facebook.com](https://developers.facebook.com) → create a Business
   app → add **WhatsApp** → register a phone number that is not already using the
   WhatsApp app.
2. Create a system user with a permanent token that has
   `whatsapp_business_messaging`.
3. Add these the same way as above:

   | Variable | Where it comes from | Secret? |
   | --- | --- | --- |
   | `WHATSAPP_ACCESS_TOKEN` | the system user token | yes |
   | `WHATSAPP_APP_SECRET` | App settings → Basic | yes |
   | `WHATSAPP_VERIFY_TOKEN` | any long random text you choose | yes |
   | `WHATSAPP_PHONE_NUMBER_ID` | WhatsApp → API setup | no |

4. WhatsApp → Configuration → Webhook: callback URL
   `https://www.railor.xyz/api/webhooks/whatsapp`, verify token the same text as
   `WHATSAPP_VERIFY_TOKEN`, then subscribe to **messages**.
5. Create a message template named `rate_target_reached`, category **Utility**,
   language **English** (`en`), with this body:

   ```
   Your Railor rate alert: {{1}} has reached {{2}}. {{3}} would deliver {{4}} for {{5}}. Compare and send here: {{6}} . Reply STOP to switch these off.
   ```

   Sample values for the review: `USD to INR`, `95.2`, `Wise`, `INR 95,200.00`,
   `USD 1,000.00`, `https://www.railor.xyz/app/saved`.

Until the template is approved, connecting works but alerts do not arrive on
WhatsApp.

## Checking it works

1. Open a saved pair → **Updates** → switch on **Threshold updates** → **Connect
   Telegram** → press **Start** in Telegram. The bot replies "Connected".
2. Set a rate just above today's best. When the daily check finds it, you get one
   message. Send `/stop` (Telegram) or `STOP` (WhatsApp) to disconnect.
