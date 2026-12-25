type Policy = {
  title: string;
  summary: string;
  sections: { id: string; title: string; paragraphs: string[] }[];
};

export const policies: Record<"privacy" | "terms" | "refunds", Policy> = {
  privacy: {
    title: "Privacy Policy",
    summary: "You can compare prices without an account. When you sign in, save a comparison or ask an agent for help, different information is involved. This policy explains what Railor keeps, who receives it and how to make a request.",
    sections: [
      {
        id: "scope",
        title: "When this policy applies",
        paragraphs: [
          "Railor operates this service and handles the personal information described here. Contact anshitraj@railor.xyz for privacy requests.",
          "This policy covers the Railor comparison website, workspaces, research tools and developer services. It applies whether you visit on your own, join a company workspace or connect another app to Railor.",
          "When you follow a provider link, that provider handles the information you give it under its own policy. Railor Pay has a separate privacy policy for merchants and people using its checkout. If your employer invited you, its own rules also apply to the information it puts in Railor.",
        ],
      },
      {
        id: "account",
        title: "Information you give us",
        paragraphs: [
          "We use your email address to send sign-in links and account messages. If you choose Google or GitHub, we receive account details such as your email and display name. You enter your password with the sign-in provider.",
          "Business applicants give us a work email, company name, website domain and team size. We check the domain and may email a verification code to confirm access. We also keep the application status and any notes or referral details you submit. If the automated check fails, contact us for help.",
          "If someone invites you to a workspace, we receive your email from them. If you contact us, we receive the address and message you provide. The contact form sends an email, so correspondence can remain in our mailbox even though the form does not save a copy in the application database.",
        ],
      },
      {
        id: "workspace",
        title: "Comparisons and workspace records",
        paragraphs: [
          "To price a route, we use details such as the amount, currencies, countries and payment method. In a workspace we may save comparisons, the providers you opened, readiness answers, monitors, alerts, team decisions and policies. We use these records to show your history, explain recommendations and notify you of changes.",
          "If you record an invoice or payment, we process the details you enter, such as the amount due, amount received, dates, fees and references. A saved record can remain in the workspace after you close the browser. Only include information you are entitled to share.",
          "When you connect a provider, we use the connection settings and credentials to perform the requests you enable. We encrypt stored provider credentials using AES-256-GCM. Only enter credentials in the dedicated connection form.",
        ],
      },
      {
        id: "ai",
        title: "Research agents and document uploads",
        paragraphs: [
          "Railor’s AI assistants, including Metabolic, can send your question, recent conversation and relevant workspace details to Google Gemini to prepare an answer. This context can include your company name, countries, currencies and business interests. Research tools may send search queries to external search services to check public sources.",
          "We save questions, answers, feedback and usage details against the workspace to review accuracy and handle charges. We may reuse facts supported by public sources in later answers. Clearing a chat in your browser does not delete the server record.",
          "If you agree to document extraction, we send the selected invoice or payslip to Google Gemini. The file may include names, addresses, pay figures or bank details. Remove unnecessary details first. You can enter figures manually instead. Review extracted values before saving them. An invoice explanation can also send amounts, currencies and country codes to Gemini.",
          "An external assistant using our read-only Model Context Protocol (MCP) tools sends tool arguments to Railor and receives results. Railor does not save those calls as chat conversations. The assistant may keep its own copy under its own privacy settings.",
        ],
      },
      {
        id: "billing",
        title: "Billing and communications",
        paragraphs: [
          "The provider shown at checkout, such as Dodo Payments or Creem, collects payment details. Railor receives the information needed to match the payment to your workspace, including transaction identifiers, amount, plan, status and billing dates. Railor does not receive your full card number.",
          "We use these records to activate plans, account for credits, address failed or duplicate charges and meet accounting obligations. Our email provider delivers sign-in messages, invitations, alerts, requested reports and support replies. Reports can include your question and the results, so check which mailbox you use.",
        ],
      },
      {
        id: "browser",
        title: "Cookies and data on your device",
        paragraphs: [
          "Railor uses cookies to keep you signed in and remember the workspace you last opened. These cookies can last up to 30 days. Short-lived cookies also help verify sign-in requests and business email codes. Blocking them can prevent sign-in or verification.",
          "Your browser can store recent views, conversation history, a selected currency pair, sidebar preferences and your document-upload choice. On a shared device, sign out and clear site data when you finish. Clearing site data can remove local history and preferences that you cannot recover from your account.",
        ],
      },
      {
        id: "analytics",
        title: "Visits, errors and API activity",
        paragraphs: [
          "For visits from AI assistants we use a recognized referring site or campaign label and a daily one-way code based on IP address and browser to estimate same-day signups. These records contain the assistant name and whether a signup followed. They use no tracking cookie and are excluded from reports after 90 days. We remove older records on the next cleanup run. Do Not Track and Global Privacy Control disable this measurement.",
          "For bank transfer comparisons, we use that daily code and a random comparison ID to count the currency pair, sign-in status, time, whether results loaded, how many providers had complete prices and the first provider link clicked. These analytics exclude payment amounts and account IDs. We delete comparison records after 180 days.",
          "Our visitor counter records the page path without the query string, referring website, whether a provider link came from an AI assistant or our API, device category, time and whether you were signed in. It uses your IP address and browser information to calculate a one-way code that changes daily. The visit record contains the code in place of the raw IP address and browser string.",
          "This counter uses no advertising cookies. It respects Do Not Track and Global Privacy Control. These settings do not disable records needed to operate an account, such as a saved comparison or a request counted against your API quota.",
          ...(process.env.NEXT_PUBLIC_POSTHOG_KEY ? [
            "We also use PostHog to measure page speed, page views and selected events such as opening a provider or creating an alert. Events may include the provider and currency pair. We use in-memory analytics with session recording and automatic event capture disabled. This configuration respects Do Not Track.",
          ] : []),
          "When enabled, Sentry receives error details to help diagnose failures. Browser error reporting is configured to exclude cookies, request headers, bodies and URL query parameters.",
          "We record API usage by key and endpoint, including response status and time taken. We use these records to show usage, enforce quotas and troubleshoot errors. Rate limits can use a one-way code derived from an IP address or email to protect the service from abuse.",
        ],
      },
      {
        id: "sharing",
        title: "Who can see your information",
        paragraphs: [
          "Workspace owners and administrators control membership. Other members can see shared records according to their access. Anyone who receives a shared comparison link may be able to read its contents. Check the details before forwarding a link.",
          "We use providers for hosting, storage, email, sign-in, research, monitoring and billing. They receive information needed for the functions described above. Apps you authorize can receive results within the access you grant. We do not sell your workspace data.",
          "We may disclose information when legally required or where permitted to investigate abuse, protect people or defend a legal claim. Providers may process information in other countries. Contact us for details about the providers and transfer arrangements relevant to your account.",
        ],
      },
      {
        id: "retention",
        title: "How long information stays",
        paragraphs: [
          "We keep account and workspace records while your account is open. To request deletion, email anshitraj@railor.xyz. We remove your account and workspace data within 30 days, subject to records we must retain by law. Leaving a shared workspace does not delete the organization’s records.",
          "Our scheduled cleanup removes individual API usage records after 14 days and site visit records after 180 days. We keep daily usage totals while the key exists. Rate-limit counters are cleared one day after their counting window closes.",
          "An app authorization code expires after five minutes and is scheduled for removal one day after expiry. Access tokens last one hour and refresh tokens last 30 days. Revoking the connection’s key disables access immediately.",
          "We keep payment and invoice records for the periods required by tax and accounting law. Support correspondence may remain available to resolve the issue and related disputes. External providers have their own retention periods for records they control.",
        ],
      },
      {
        id: "choices",
        title: "Your choices and privacy rights",
        paragraphs: [
          "You can change team access in Settings under Team, turn off alerts and revoke provider connections. Under Developers, revoke a key to stop future access by an app. Revocation cannot recall data an app already received.",
          "Depending on where you live, you may have rights to access, correct, delete or obtain a portable copy of personal information, restrict or object to certain uses, withdraw consent for future processing or complain to a data protection authority.",
          "Email anshitraj@railor.xyz from your account address. Tell us which workspace and records your request concerns. We may need to verify your identity or authority to act for a team. Please leave out passwords, API keys and full financial details.",
        ],
      },
      {
        id: "changes",
        title: "Updates to this policy",
        paragraphs: [
          "We update this page when our features or data practices change. The date at the top identifies the latest revision. If you have questions about a change or an earlier request, contact anshitraj@railor.xyz.",
        ],
      },
    ],
  },
  terms: {
    title: "Terms of Service",
    summary: "These terms explain what you can expect from Railor, how to use our research and developer tools, and what happens when you buy credit or start a plan.",
    sections: [
      {
        id: "agreement",
        title: "Using Railor",
        paragraphs: [
          "Your agreement is with Railor, the operator of this service. Contact anshitraj@railor.xyz about these terms.",
          "These terms apply to the Railor comparison site, workspaces, research agents, API and connected tools. By using these services, you agree to these terms. If you use Railor for an organization, you must have permission to act for it and accept these terms on its behalf.",
          "Use Railor only if you can enter into this agreement under the laws that apply to you. The Privacy Policy explains how we handle information. The Refund Policy covers purchases of Railor credit and plans. Separate terms apply to Railor Pay checkout and to services you buy from other providers.",
        ],
      },
      {
        id: "service",
        title: "What Railor does",
        paragraphs: [
          "Railor brings together information about transfer providers, prices, requirements, availability and limits. You can compare routes, monitor changes and keep records of decisions. Creating a comparison, recording an invoice or running a simulation does not send money.",
          "You choose your transfer provider and enter into a separate agreement with it. The provider handles your funds, checks identity and eligibility, and sets the final price and delivery conditions. Railor does not hold your transfer funds or provide banking, exchange, investment, tax or legal advice.",
        ],
      },
      {
        id: "prices",
        title: "Reading prices and recommendations",
        paragraphs: [
          "A comparison reflects the amount, route, time and assumptions shown. An exchange rate can change between the comparison and checkout. Funding methods, intermediary fees, recipient bank charges and introductory offers can also change the amount received.",
          "Check the source and verification date where available. An unknown fee does not mean a zero fee. A readiness result is an estimate based on published requirements. Only the provider can approve you or confirm whether a route is available for your transaction.",
          "Before committing funds, confirm the total cost, recipient details, arrival estimate and cancellation rules directly with the provider. If a transfer is missing or delayed, contact the provider that accepted it. You can report incorrect comparison data to Railor.",
        ],
      },
      {
        id: "research",
        title: "AI answers and uploaded files",
        paragraphs: [
          "Research agents can misread a source, omit an exception or produce an incorrect calculation. Review the cited material and check important figures before using an answer in a decision. Have a qualified person review decisions that affect someone’s pay, eligibility or legal rights.",
          "Only upload invoices, payslips and other documents you have permission to process. Remove unnecessary personal information. If you authorize extraction, review the proposed amounts and currencies before saving or sharing them.",
        ],
      },
      {
        id: "account",
        title: "Your account and team",
        paragraphs: [
          "Provide accurate information and keep your sign-in email secure. Do not forward a sign-in link or verification code. If someone gains access to your account, contact anshitraj@railor.xyz promptly.",
          "The organization controls its shared workspace records, including policies, decisions and connections. Owners and administrators are responsible for inviting the right people, assigning appropriate permissions and removing access when a member leaves.",
          "Only connect provider accounts that you are authorized to use. Check the access you grant to any external application. Revoking a connection stops future use through that connection but does not reverse a completed action.",
        ],
      },
      {
        id: "content",
        title: "Your content and our materials",
        paragraphs: [
          "You or your organization retain your rights in the information you submit. You give Railor permission to store, process, display and share it as needed to provide the features you use. For example, we need to process a saved route to send you an alert.",
          "Railor and its licensors retain their rights in the software, design and original materials. Providers retain their rights in their names, logos and published material. When sharing a comparison, preserve the source, date and assumptions so readers can understand the result.",
        ],
      },
      {
        id: "acceptable-use",
        title: "Keeping the service safe",
        paragraphs: [
          "Do not use Railor to commit fraud, impersonate another person, infringe someone’s rights or access a workspace without permission. Do not interfere with the service, distribute malicious software, scrape protected pages or bypass access controls, quotas or billing.",
          "Use the documented API for automated access. Do not present an estimate as a guaranteed provider quote, imply a provider has endorsed you or present Railor’s research as independently verified work of your own.",
        ],
      },
      {
        id: "developers",
        title: "API keys and connected apps",
        paragraphs: [
          "Keep live API keys on a secure server. We show the full key when it is created and store a hash for verification. Revoke exposed keys immediately and replace them in your integrations. Review authorized apps and usage in Developers.",
          "Requests are metered against applicable workspace and key limits. Requests above an enforced limit can be refused. Check the response and wait for the allowance to reset before retrying. Our read-only MCP tools let an assistant retrieve comparison information. Review the assistant’s own terms before sending it sensitive information.",
        ],
      },
      {
        id: "billing",
        title: "Plans, credit and renewal",
        paragraphs: [
          "Railor lists plan and wallet prices in US dollars. Review the total, tax, payment method and renewal details at checkout. Dodo Payments or Creem acts as merchant of record for the card purchases it processes. The receipt identifies the provider for your purchase.",
          "Recurring plans renew at the interval shown at checkout until cancelled. You can stop renewal under Manage plan. You keep access through the paid period. A failed renewal may be retried and paid features may become unavailable if payment is not completed.",
          "Wallet credit pays for Railor features such as research answers. You cannot transfer credit to another user, spend it with another provider or use it as a deposit account. Our Refund Policy explains unused credit, failed answers and billing mistakes.",
        ],
      },
      {
        id: "availability",
        title: "Changes and ending access",
        paragraphs: [
          "Maintenance, provider outages and source changes can interrupt comparisons, alerts or API results. Beta features may change or be withdrawn. Features marked as coming soon are not included in what you can use today.",
          "You can stop using Railor at any time. Cancel recurring billing separately and save records you need before requesting account deletion. We may restrict access to address misuse, a security risk or a legal requirement. Contact us if you think access was restricted by mistake.",
        ],
      },
      {
        id: "liability",
        title: "Responsibility and legal rights",
        paragraphs: [
          "We provide the service as available. To the extent permitted by law, we do not guarantee uninterrupted access, accuracy or fitness for a particular purpose, and we are not liable for losses caused by relying on third-party information shown in Railor.",
          "These terms do not exclude responsibilities or consumer protections that applicable law does not allow us to exclude. Contact us about a dispute with your account email, a description of the issue and the outcome you are seeking. You retain any right to pursue remedies available under applicable law.",
        ],
      },
      {
        id: "changes",
        title: "Updates and questions",
        paragraphs: [
          "We may revise these terms when the service, billing arrangements or legal requirements change. The date at the top identifies the latest version. If you have a question about how the terms apply to your account, email anshitraj@railor.xyz.",
        ],
      },
    ],
  },
  refunds: {
    title: "Refund Policy",
    summary: "You can request a refund of unused paid credit within 14 days of a top-up. Different rules apply to subscriptions, failed research answers and mistaken charges.",
    sections: [
      {
        id: "scope",
        title: "Which payments are covered",
        paragraphs: [
          "This policy covers purchases of Railor plans and wallet credit. For a transfer you arranged with a provider you found on Railor, contact that provider directly. For goods or services purchased through a merchant’s Railor Pay checkout, contact the merchant shown on your receipt.",
        ],
      },
      {
        id: "credit",
        title: "Unused wallet credit",
        paragraphs: [
          "Request a refund within 14 days of the top-up you want refunded. The window applies separately to each top-up. We can refund the unused portion of the money you added. Credit used for completed answers, API requests or alerts is not refundable.",
          "For example, if you added $20 and spent $6 of that top-up, you can request the remaining $14 within the 14-day window. Refunded credit is removed from the wallet. Sign-up and promotional credits have no cash value.",
        ],
      },
      {
        id: "answers",
        title: "When a research answer fails",
        paragraphs: [
          "If a Railor AI assistant fails to deliver an answer or only asks for clarification, the charge is automatically returned to your Railor wallet. This restores credit rather than issuing a payment to your card or bank.",
          "Some longer reports can finish after you close the tab. Check your email and wallet activity first. If you still see a charge without an answer or a credit, send us the request reference and approximate time.",
        ],
      },
      {
        id: "plans",
        title: "Cancelling a paid plan",
        paragraphs: [
          "Open Manage plan and cancel renewal before the next billing date to stop future renewals. Your paid features remain available through the end of the period you paid for. Cancelling does not trigger a partial refund for the unused days of a month.",
        ],
      },
      {
        id: "mistakes",
        title: "Duplicate or unauthorized charges",
        paragraphs: [
          "If you were charged twice for the same purchase or charged for something you did not buy, we refund the mistaken charge in full once verified. Report it promptly. If you suspect unauthorized use of your payment method, contact your bank or payment provider as well.",
        ],
      },
      {
        id: "request",
        title: "How to request a refund",
        paragraphs: [
          "Use the contact form and choose payments, or email anshitraj@railor.xyz from the address on your account. Include the date, amount, currency, workspace and a short explanation. A receipt or checkout reference helps us find the payment.",
          "Please do not send full card numbers, security codes, passwords, one-time codes or API keys. If we need more details to identify the charge, we can ask for a transaction reference.",
        ],
      },
      {
        id: "timing",
        title: "Where the money goes",
        paragraphs: [
          "A card or UPI refund goes back to the original payment method through the billing provider shown on your receipt, such as Dodo Payments or Creem. Your bank or payment provider can take several business days to display the refund. If it is missing, contact us with the original payment reference.",
          "This policy does not limit any cancellation, refund or dispute rights you have under applicable law.",
        ],
      },
    ],
  },
};
