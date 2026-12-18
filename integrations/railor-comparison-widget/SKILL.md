---
name: railor-comparison-widget
description: Embed or update a Railor money transfer comparison widget using a published URL and verify the integration on desktop and mobile.
---

# Railor comparison widget

Use the customer's published widget URL or personalized instructions from Railor → Developers → Comparison widget. If the URL is missing, ask for the updated AI prompt or SKILL.md and the destination page. Draft settings cannot produce a working URL. Never invent an ID or request API keys.

## Choose the placement

- **List** fits comparison pages. Keep the rows and payout amounts together.
- **Calculator** fits a checkout or transfer form. Keep both currency selectors and the swap control visible.
- **Side by side** fits a comparison page. Allow the offers to stack on phones.

## Integrate

1. Inspect the host app's routing, component conventions and target page. Build a small reusable component using its existing styles. Keep the published HTTPS URL and dimensions. The widget ID determines the saved transfer, profile, theme and layout.
2. Embed the exact published URL in a borderless iframe. Railor renders the design and pricing. Style only the surrounding page. Keep a descriptive title, a fluid width, lazy loading and no-referrer. Leave scrolling available for larger text sizes.
3. Render the frame on an HTTPS page. If the site restricts frames, explain the exact frame-src origin needed. Avoid global policy changes.
4. Keep the Railor attribution and pricing disclaimers visible. Use the hosted comparison. Do not hard-code financial figures, access the frame's DOM, collect visitor credentials or use private web endpoints.
5. Verify desktop and 320px layouts, keyboard navigation, amount changes, currency swaps and the full comparison link. For Calculator, check the amount presets. For Side by side, check the payout difference and single-provider fallback. Report any unverified behavior.

To change the initial configuration, use a newly published URL. Keep the previous widget available until the replacement has been verified. Leave billing and unpublishing to the workspace owner.
