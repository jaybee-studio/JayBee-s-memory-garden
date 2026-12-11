# Three-package platform — staging review

Branch: preview/three-package-platform. Production main untouched. Preview intentionally sets GARDEN_PREVIEW=true: order form returns a clearly labeled mock result, live Supabase login/write disabled, existing Telegram URL preserved for later approved deployment. Existing 3D demo and public stock images retained.

## Review locally
Run `python3 -m http.server 8080` in the repository root. Open localhost:8080.
Choose a package, test the order modal, select your own images in the creator, enter names/date/letter, create a local garden, then start the 3D tour. Image objects stay in the browser until cleared/reloaded; no upload or purchase occurs. The gallery shows up to 20/50/100 photos, the existing 3D path shows the first 20 for performance. Day/night and season controls remain in the original garden UI.

## Backend staging architecture
- Run supabase/platform-v2.sql on a separate test Supabase project (not production).
- Deploy backend/platform-worker.mjs on a new free Cloudflare Worker only after approval.
- Configure SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, ADMIN_TOKEN, TURNSTILE_SECRET as server secrets; ALLOWED_ORIGIN exact frontend origin.
- Set up Turnstile on the staging frontend. POST /drafts with {tier,names,since,letter,challenge}. Returns a server-priced pending draft and 256-bit owner token. Do not expose token in URLs, public Git or logs.
- PUT /drafts/:id/photos/:position, Authorization Bearer ownerToken, actual image body JPEG/PNG/WebP, max 2 MB each; cap per tier enforced server side. Client should resize/re-encode photos before sending to strip metadata. GET /drafts/:id and GET /drafts/:id/photos/:photoId require bearer token.
- Existing Telegram order flow remains separate. In production, include draft ID with the order reference and use the current worker. The customer does not mark payment paid.
- After checking actual bank transfer, admin POST /drafts/:id/confirm with bearer ADMIN_TOKEN and exact {orderRef,paymentReference,amount}. Amount must match server tier; conditional update prevents double confirmation. This is manual verification, not a bank integration.
- Owner POST /drafts/:id/share after paid -> separate viewer token. Viewer token can read only this paid garden. Share credentials should stay in URL fragments, never query strings, and frontend should fetch photos with Bearer, then render object URLs (not direct public bucket URLs).
- API/UI integration, Turnstile widget, buyer recovery and share route still need staging deployment and end-to-end testing before launch. Do not enable production flags until tested. Add admin payment audit, draft expiry and cleanup, per-IP rate limit/quota monitoring, and operational backup/restore before public launch.
- Never commit customer data or service keys. Free-tier quotas are finite; prevent public uploads until quota/rate controls are configured.

## Validation
All inline JavaScript, builder and backend pass Node syntax checks. Local browser integration attempt was blocked by missing Chromium binary. Real API/SQL, mobile visual render, Telegram delivery, and payment operations remain untested in this branch.
