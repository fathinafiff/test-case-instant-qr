# Phased Plan

## Goal

Build a Next.js food chat webapp where users upload a food image, receive an FDA-style nutrition label grounded by OpenRouter Sonar, and continue a smooth chat about the food.

## Assumptions

- `OPENROUTER_API_KEY` already exists in `.env.local`.
- Default model is `perplexity/sonar` for image analysis and nutrition-grounded responses.
- Chat can expose a small allowlist of other OpenRouter model IDs after the initial analysis.
- Nutrition values are estimates with assumptions and confidence, not medical advice.
- Local development uses Postgres from `pgvector/pgvector:pg16`.

## Open Questions

- None blocking for Phase 1.

## Phases

### Phase 1: Working Food Chat Slice

Goal:
Create the usable single-screen app: upload image, call a server route using OpenRouter SDK, render an FDA-style nutrition label, and support follow-up chat in-memory.

Tasks:

- Replace starter UI with a polished app shell, image uploader, nutrition label panel, and chat stream.
- Add server route for analysis/chat that keeps `OPENROUTER_API_KEY` server-side.
- Install OpenRouter SDK and any minimal runtime dependencies with Bun.
- Add structured response handling for food name, serving estimate, nutrition facts, assumptions, and chat reply.
- Add graceful states for no image, loading, API error, ambiguous food, and missing nutrition values.

Files:

- `src/app/page.tsx`
- `src/app/globals.css`
- `src/app/api/chat/route.ts`
- `src/lib/openrouter.ts`
- `src/lib/nutrition.ts`
- `package.json`

Test:

- `bun run lint`
- `bun run build`
- Manual browser test: upload a food photo, verify label renders, send follow-up chat.

Approval gate:
Ask before continuing.

### Phase 2: Drizzle + Local Pgvector Persistence

Goal:
Persist sessions, image metadata, nutrition estimates, messages, and selected model in Postgres.

Tasks:

- Add `docker-compose.yml` using `pgvector/pgvector:pg16`.
- Add Drizzle config, schema, and migration scripts.
- Store each analysis session and chat turn.
- Add basic recent-session loading for the current browser session.
- Enable the `vector` extension for future semantic memory without building retrieval yet.

Files:

- `docker-compose.yml`
- `drizzle.config.ts`
- `src/db/schema.ts`
- `src/db/client.ts`
- `src/app/api/chat/route.ts`
- `package.json`

Test:

- Start Postgres locally.
- Run migrations.
- Verify a food analysis and follow-up messages persist.

Approval gate:
Ask before continuing.

### Phase 3: Model Controls + Conversation Polish

Goal:
Make chat feel natural and controllable while keeping Sonar as the nutrition-grounded default.

Tasks:

- Add model selector with a safe allowlist and remember selected model per session.
- Improve prompt design for concise, conversational follow-ups.
- Add clarifying-question flow when the image or portion is ambiguous.
- Add citations/source display when Sonar returns source metadata.
- Add retry and partial failure handling.

Files:

- `src/app/page.tsx`
- `src/app/api/chat/route.ts`
- `src/lib/openrouter.ts`
- `src/lib/models.ts`

Test:

- Switch models during chat.
- Verify Sonar remains default for food analysis.
- Verify ambiguous image flow asks for more detail instead of fabricating numbers.

Approval gate:
Ask before continuing.

### Phase 4: Nutrition History + Pgvector Memory

Goal:
Use stored history to support useful food memory features.

Tasks:

- Generate embeddings for meal summaries if a suitable embedding model is configured.
- Store vectors in Postgres.
- Add retrieval for questions like “compare this to yesterday” or “what pattern do you see?”
- Keep retrieval scoped to the user/session until auth exists.

Files:

- `src/db/schema.ts`
- `src/lib/embeddings.ts`
- `src/app/api/chat/route.ts`

Test:

- Verify similar meals can be retrieved.
- Verify unrelated sessions are not mixed.

Approval gate:
Ask before continuing.
