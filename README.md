# Sonifer store

Online store with live stock counts for a Telegram-based warehouse seller.
Uzbek and Russian, customer site and seller panel, installable on phones, ready to open inside Telegram.

## Stack
- Frontend: plain JavaScript, bundled with esbuild (`node build.mjs` → `dist/`)
- Backend: Supabase project `sonifer-store` (ref `iihdcvoaiwewuddpxxim`, Frankfurt)
  - Postgres with row-level security on every table
  - `place_order` checks and reduces stock in one transaction, so two buyers can never buy the last item twice
  - Realtime updates for stock, chat, orders and notifications
  - Storage buckets: `products` (seller photos/videos), `uploads` (customer chat/review photos)

## Deploy (Vercel or Cloudflare Pages)
- Install command: `npm install`
- Build command: `node build.mjs`
- Output directory: `dist`

## Before launch
1. Supabase → Authentication → Sign In / Providers → turn on **Allow anonymous sign-ins** (customers need it to order and chat).
2. Seller login: `seller@sonifer.uz`. Change the password in the seller panel → Do'kon.
3. Later: Telegram bot (login + order alerts + Mini App).
