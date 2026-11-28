# AI Auditor architecture

The Auditor is an optional Node.js API route in the existing Next.js app. The browser sends a public website URL, an SPL mint address, and an investigation prompt. The server validates the URL, calls Firecrawl v2 `POST /v2/scrape` with a bounded JSON schema, reads current Devnet mint state and linked VouchVault accounts from canonical RPC, runs the deterministic verifier, then calls Groq's OpenAI-compatible chat completions API with a short allowlist of read-only functions. Findings are returned separately from the model's prose; clients should treat the deterministic statuses as authoritative.

The schema retains claim category/value/unit, excerpt, confidence, ambiguity, source URL/title, and extraction timestamp. Scraped text and user prompts are untrusted. The response signs source claims with a server HMAC using the Groq key; follow-up requests cannot alter extracted claims without invalidating the signature. Follow-ups refresh Devnet evidence and recompute statuses. The model has no wallet, signing key, arbitrary HTTP, shell, SQL, or write-on-chain tool. Tool calling is bounded to three model turns and three tool calls per turn; each Groq request times out after 15 seconds and output is capped. `GROQ_MODEL` controls the model; the default is `openai/gpt-oss-20b`.

Solana evidence uses the existing deployed program ID and account discriminators from the checked-in IDL. It reads the SPL mint, startup account linked by mint, its derived allocation ledger, and vault token balances. The RPC cluster is fixed to Devnet. The service does not enumerate transaction history for schedules and therefore reports vesting duration/cliff/start commitments as `UNVERIFIABLE`. A vault balance is not evidence of intended future use. Mint account history and current state are distinct.

There is no configured Supabase project or credential in this workspace, so reports are returned to the client and not persisted or shareable by URL. This avoids adding database/auth complexity before persistence is available.

## Configure

Set `FIRECRAWL_API_KEY`, `GROQ_API_KEY`, and optionally `GROQ_MODEL` in `packages/web/.env.local` for local development or as server environment variables in the deployment platform. Do not expose them with `NEXT_PUBLIC_`. A Firecrawl CLI login does not configure these application variables. Restart local Next.js or redeploy after setting them. The Auditor returns a clear 503 setup message if either required key is missing.

## Current boundaries

- One public source URL is researched per run; additional documentation URL input is not implemented yet.
- The URL validator rejects private literals, local hostnames, and DNS names resolving to private ranges before Firecrawl is called. Firecrawl controls the actual remote fetch and redirects; the app cannot pin the provider's network connection.
- Allocation comparison is limited to explicitly named VouchVault buckets. Founder/team/investor allocations are not equated with the protocol's startup reserve.
- Percentages are compared exactly against actual supply and base units. Unsupported precision and ambiguous units are `UNVERIFIABLE`.
- No transaction-signature claim extraction, full account history, vesting schedule enumeration, caching, persistence, or report sharing is implemented.
- Groq can explain and retrieve a supplied Devnet transaction signature; it cannot change statuses. Its explanation can still be mistaken, so source and account links remain visible.
