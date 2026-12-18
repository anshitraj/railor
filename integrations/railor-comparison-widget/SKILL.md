---
name: railor-comparison-widget
description: Embed or update a Railor money transfer comparison widget using a published URL and verify the integration on desktop and mobile.
---

# Railor comparison widget

Use the customer's published widget URL or personalized instructions from Railor → Developers → Comparison widget. If the URL is missing, ask for the updated AI prompt or SKILL.md and the destination page. Draft settings cannot produce a working URL. Never invent an ID or request API keys.

## Choose the placement

- **List** fits comparison pages. Keep the rows and payout amounts together.
- **Spotlight** fits a sidebar or a narrow article. Provide enough room for the provider switcher. Stack below the main content on phones.
- **Breakdown** fits a full column in an invoice or payroll screen. Allow the fee, rate and payout rows to reflow on phones.

## Integrate

1. Inspect the host app's routing, component conventions and target page. Build a small reusable component using its existing styles. Keep the published HTTPS URL and dimensions. The widget ID determines the saved transfer, profile, theme and layout.
2. Use the host framework to embed the published URL in an iframe. Keep a descriptive title, a fluid width, lazy loading and no-referrer. Leave scrolling available for larger text sizes.
3. Render the frame on an HTTPS page. If the site restricts frames, explain the exact frame-src origin needed. Avoid global policy changes.
4. Keep the Railor attribution and pricing disclaimers visible. Use the hosted comparison. Do not hard-code financial figures, access the frame's DOM, collect visitor credentials or use private web endpoints.
5. Verify desktop and 320px layouts, keyboard navigation, amount changes, currency swaps and the full comparison link. For Spotlight, check provider switching. For Breakdown, check fee currency and unavailable values. Report any unverified behavior.

To change the initial configuration, use a newly published URL. Keep the previous widget available until the replacement has been verified. Leave billing and unpublishing to the workspace owner.
