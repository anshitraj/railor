# Email logo assets

`logos.json` contains the original PNG bytes as base64 for inline MIME attachments.
Importing them includes the logos in serverless bundles without filesystem paths
or network requests during sign-in. Keep these assets unchanged.

| Logo | Source |
| --- | --- |
| Railor mark | `apps/web/public/brand/railor-r.png` |
| Resend black wordmark | https://cdn.resend.com/brand/resend-wordmark-black.png |

Resend's official brand kit: https://resend.com/brand.

## Transactional emails

`wordmark.json` contains a static 224px PNG of `public/brand/railor-logo.png` resized with Sharp for light backgrounds. Sign-in uses just this mark. Subscription emails still use the inline PNG icons in `sign-in-assets.json`, generated with `generate-assets.py` (Pillow).
