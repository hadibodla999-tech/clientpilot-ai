# ClientPilot AI

Embeddable AI lead-qualification and booking SaaS. A business signs up, uploads a knowledge base, and pastes one `<script>` tag. The widget answers FAQs with RAG, qualifies leads into strict JSON, books slots, and sends a Stripe Test Mode checkout link.

Solo developer. Public portfolio repo: `hadibodla999-tech/clientpilot-ai`.

## Hard constraints

- **$0 and no credit card** for every service. Use free tiers and test modes only. If a service asks for a card, find another option.
- **MVP scope only.** Build these three things and nothing else:
  1. Multi-tenant business onboarding and knowledge-base upload.
  2. Embeddable chat widget: RAG FAQ answers, strict-JSON lead qualification, slot booking, Stripe Test Mode checkout link.
  3. Admin dashboard: leads, bookings, widget embed snippet.
- **Demo data only.** Gemini's free tier may use prompts for training. Do not put real client data into it.

## Stack

| Layer | Choice |
|---|---|
| App | Next.js 15 App Router, TypeScript strict, one repo, deployed on Vercel Hobby |
| AI | Google AI Studio free tier via Vercel AI SDK (`ai`, `@ai-sdk/google`) |
| Chat / extraction | `GEMINI_CHAT_MODEL` (flash), `GEMINI_LITE_MODEL` (flash-lite) |
| Embeddings | `gemini-embedding-001`, 768 dims, **L2-normalize before insert** (Gemini normalizes only full 3072-dim output) |
| DB / Auth | Supabase free: Postgres + pgvector + Auth, RLS on `business_id` |
| Payments | Stripe Test Mode, one platform account, Checkout Sessions + webhook. No Connect. |
| Validation | Zod at every trust boundary: request bodies, LLM output, webhooks, env |
| CI | GitHub Actions: `ci.yml` on PRs, `keepalive.yml` cron |

Model IDs live in env vars only. A model rename means editing `.env`, not code.

## Folder tree

```
app/
  (auth)/login/               Supabase Auth
  (dashboard)/
    onboarding/               business profile, hours, slot length, deposit
    knowledge/                KB upload
    leads/                    lead list
    bookings/                 booking list
    embed/                    copy-paste <script> snippet
  embed/[businessId]/page.tsx widget UI, rendered inside an iframe
  api/
    chat/route.ts             RAG answer + lead extraction (streams)
    kb/route.ts               chunk, embed, normalize, insert
    slots/route.ts            free slots = weekly_hours minus bookings
    bookings/route.ts         create booking (+ checkout session if deposit)
    stripe/webhook/route.ts   checkout.session.completed -> payment_status='paid'
    health/route.ts           pings Supabase; keep-alive target
lib/
  supabase.ts                 server + browser clients
  ai.ts                       model + embedding helpers
  schemas.ts                  all Zod schemas (Lead, Booking, Business, env)
  slots.ts                    slot generation (pure, unit-tested)
public/widget.js              loader: injects iframe to /embed/[businessId]
supabase/migrations/          SQL only; schema changes go here
.github/workflows/
  ci.yml                      tsc --noEmit, lint, next build
  keepalive.yml               cron every 4 days: curl $APP_URL/api/health
```

The widget is an iframe on purpose: it isolates CSS and JS from the host site. Do not build a shadow-DOM bundle.

## Data model (core)

- `businesses`: `id`, `owner_id`, `name`, `timezone`, `weekly_hours` (jsonb), `slot_duration_mins`, `deposit_cents` (0 = free call).
- `kb_chunks`: `business_id`, `content`, `embedding vector(768)`. Use cosine distance.
- `leads`: `business_id`, `name`, `email`, `phone`, `need`, `budget`, `timeline`, `score`, `raw` (jsonb). The shape is the `Lead` Zod schema.
- `bookings`: `business_id`, `lead_id`, `starts_at`, `status` (`'confirmed'`), `payment_status` (`'not_required' | 'unpaid' | 'paid'`), `stripe_session_id`.
  - Unique index on `(business_id, starts_at)` blocks double-booking.
  - Booking is `confirmed` immediately. `deposit_cents > 0` sets `unpaid` and creates a Checkout Session. `deposit_cents = 0` sets `not_required`.

Every table has RLS on `business_id`. Dashboard queries use the user session. Public widget routes use the service-role key on the server only, and they must check that `businessId` exists before doing anything.

## Commands

```bash
npm install
npm run dev                 # http://localhost:3000
npx tsc --noEmit
npm run lint
npm run build
npx supabase db push        # apply supabase/migrations
stripe listen --forward-to localhost:3000/api/stripe/webhook
```

Env (`.env.local`, never committed): `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `GOOGLE_GENERATIVE_AI_API_KEY`, `GEMINI_CHAT_MODEL`, `GEMINI_LITE_MODEL`, `GEMINI_EMBED_MODEL`, `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `NEXT_PUBLIC_APP_URL`. Parse them once with Zod in `lib/schemas.ts`.

## Code rules

- **Ponytail minimalism.** Write the smallest change that fully works. No abstraction, wrapper, option or "for later" code nobody asked for. Deletion beats addition.
- **Reuse before writing.** Order: existing code, then platform/stdlib, then an installed dependency. Never add a dependency for a few lines.
- **Strict TypeScript.** `strict: true`. No `any`, no unchecked `as` casts. Types come from Zod (`z.infer`). Do not hand-write duplicate types.
- **LLM output is untrusted.** Get structured data with `generateObject` and a Zod schema. Never `JSON.parse` free text.
- **Vercel React best practices.** Server Components by default. Add `'use client'` only for interactivity. Fetch on the server, in parallel (`Promise.all`), with no waterfalls. Keep the widget bundle small.
- **Security at trust boundaries.** Verify Stripe webhook signatures. Never send the service-role key to the client. Rate-limit public widget routes to protect the Gemini quota.
- **Tests.** Pure logic (slots, normalization, schemas) gets one small test. Trivial UI does not.
- Comment only the *why*. Mark known limits as `// shortcut: <limit>, <when to upgrade>`.

## Git workflow

- `main` is always deployable. Every merge goes live on Vercel.
- Branch from `main`: `feat/<slug>`, `fix/<slug>`, `chore/<slug>`, `docs/<slug>`. One MVP slice per branch.
- Open a PR. The title follows Conventional Commits (`feat: widget chat`).
- CI (`tsc --noEmit`, lint, `next build`) must be green. Test the widget on the Vercel preview URL.
- Squash-merge, then delete the branch.
- A branch ruleset on `main` blocks direct pushes. The only direct commit to `main` was the CLAUDE.md bootstrap.

## Session hygiene (shared Claude Pro quota)

- Start every session with `/caveman` and `/ponytail full`.
- Keep each session to one branch and one slice.
- Before ending a session, run `/handoff` so the next session resumes without re-reading the repo.
- Do not re-explore code that CLAUDE.md already describes. Read only the files the task touches.
