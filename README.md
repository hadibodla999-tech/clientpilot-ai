# ClientPilot AI

Embeddable AI lead-qualification and booking widget. A business signs up, uploads a knowledge base, and pastes one `<iframe>`. The widget answers FAQs from the knowledge base, qualifies leads into validated JSON, books a slot, and sends a Stripe Test Mode deposit checkout.

Portfolio project. Runs on free tiers and test modes only ($0, no card). Demo data only: Gemini's free tier may train on prompts.

## Architecture

```
Visitor ── iframe /widget/[slug] ──► /api/widget/chat   embed → pgvector top-4 → answer + lead extraction
                                  ├► /api/widget/slots  weekly_hours − bookings → free slots
                                  └► /api/widget/book   insert booking → Stripe Checkout (if deposit)
Stripe ── checkout.session.completed ─► /api/webhooks/stripe ─► payment_status = 'paid'
Owner ── /login → /dashboard (business, knowledge, leads & bookings, embed snippet)
```

| Layer | Choice |
|---|---|
| App | Next.js 15 App Router, TypeScript strict, Tailwind 4, Vercel Hobby |
| AI | Vercel AI SDK + Google AI Studio (Gemini flash for chat, flash-lite for extraction) |
| DB / Auth | Supabase Postgres, pgvector, Auth, RLS on every table |
| Payments | Stripe Checkout (Test Mode) + signed webhook |
| Validation | Zod on request bodies, LLM output and webhooks |
| CI | GitHub Actions: `tsc --noEmit`, lint, `next build`; keep-alive cron |

## RAG and lead extraction

1. **Ingest** (`POST /api/knowledge`): text is split into 800-char chunks with 100 overlap. Each chunk is embedded with `gemini-embedding-001` at 768 dims, then L2-normalized (Gemini normalizes only the full 3072-dim output) and stored in `vector(768)` with an HNSW cosine index.
2. **Answer** (`POST /api/widget/chat`): the last user message is embedded, `match_knowledge_chunks` returns the 4 nearest chunks, and the chat model answers using only that context.
3. **Qualify**: in parallel, `generateObject` with the `Lead` Zod schema extracts name, email, phone, intent, budget, timeline and `qualified`. LLM output is never parsed as free text. The lead row is upserted per conversation.

## Deposit booking flow

1. Visitor picks a date; `freeSlots()` (pure, unit-tested) subtracts confirmed bookings from the owner's weekly hours in the business timezone.
2. `POST /api/widget/book` re-validates the slot, inserts the booking (a partial unique index on `(business_id, starts_at)` blocks double-booking), and sets `payment_status` to `not_required` or `unpaid`.
3. With `deposit_cents > 0` it creates a Checkout Session and the widget redirects to Stripe. Return URLs are `/widget/[slug]?paid=1|0`.
4. The webhook verifies the Stripe signature and marks the booking `paid`.

Security: service-role key is server-only and used only by public widget and webhook routes, which check the business exists first. Dashboard queries run as the user under RLS. Public routes are rate-limited (in-memory; swap for Upstash if abused).

## Local setup

```bash
npm install
cp .env.example .env.local   # fill in keys
npx supabase db push         # applies supabase/migrations
npm run dev                  # http://localhost:3000
stripe listen --forward-to localhost:3000/api/webhooks/stripe   # copy whsec_ into STRIPE_WEBHOOK_SECRET
```

Checks: `npx tsc --noEmit && npm run lint && node --test lib/*.test.ts && npm run build`.

## Deploy (Vercel)

Import the repo, add every variable from `.env.example`, set `NEXT_PUBLIC_APP_URL` to the deployment URL, and point a Stripe Test Mode webhook at `/api/webhooks/stripe` for `checkout.session.completed`. Set repo secret/variable `APP_URL` so `keepalive.yml` pings `/api/health` and the free Supabase project does not pause.

## Known limits

- Rate limiting is per serverless instance.
- Slot generation is off by up to 1h inside a DST gap.
- No Stripe Connect: one platform account collects all deposits.
