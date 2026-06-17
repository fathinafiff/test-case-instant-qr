# Food Chat Webapp

## Current Understanding

Build a simple Next.js webapp where a user uploads a food photo, receives an FDA-style nutrition label estimate, then continues a natural chat about the food.

## Decisions

- Use existing Next app: The project is a fresh starter, so the first implementation can be a focused single-screen app.
- Use `OPENROUTER_API_KEY`: The user already configured `.env.local`, so server-side routes should call OpenRouter rather than exposing the key in the browser.
- Treat nutrition facts as estimates: A photo alone cannot provide exact serving size or ingredients.
- Use Drizzle with local Postgres: Local development should use the `pgvector/pgvector:pg16` image.
- Use OpenRouter SDK with Sonar: `perplexity/sonar` should handle image analysis and nutrition-grounded answers because the app needs current, real-data nutrition context.
- Allow model switching after analysis: Chat should default to Sonar but expose other configured models for follow-up conversation.
- Persist Phase 2 records with Drizzle: Store sessions, uploaded image metadata, nutrition estimates, and chat messages in local Postgres when available.
- Split analysis and follow-up responses: Initial image analysis returns strict JSON for the label; follow-up chat returns plain text to avoid JSON parse failures.

## Open Questions

- None blocking. Phase 2 keeps `pgvector` enabled with a nullable `meal_embedding` column for later semantic memory.

## Edge Cases

- No photo uploaded: Prompt the user to upload before analysis.
- Ambiguous food image: Ask a concise follow-up question instead of inventing exact facts.
- Nutrition estimate uncertainty: Show confidence and assumptions near the label.
- Follow-up chat reply: Render paragraphs, bold text, and bullet lists cleanly; do not show the hidden analysis command in the chat stream.

## Next Action

Create the phased implementation plan and wait for approval before coding Phase 1.
