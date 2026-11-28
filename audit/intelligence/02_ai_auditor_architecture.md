# AI Auditor architecture

Implemented: a Next.js Node route accepts a website URL, mint, and prompt. It invokes Firecrawl, reads Devnet evidence, compares claims deterministically, then asks Groq to explain and optionally use a small allowlist of read-only functions. The response signs source claims with a server HMAC; a separate follow-up route verifies this context, re-reads current Devnet evidence and recalculates statuses.

Not implemented: Supabase persistence, shareable reports, multi-source input, durable investigation sessions, per-user quotas, or authentication. No Supabase project/credentials were found. Provider calls are optional; core wallet and RPC app routes do not depend on them.

The model cannot sign, transfer, access wallets, execute shell/SQL, or mutate program state. Findings are returned independently from AI prose.
