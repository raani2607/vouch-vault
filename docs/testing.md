# AI Auditor testing

Run the Auditor and existing web tests with:

```sh
pnpm --filter @vouchvault/web test
pnpm --filter @vouchvault/web typecheck
pnpm --filter @vouchvault/web lint
pnpm --filter @vouchvault/web build
```

The Auditor unit tests cover matching token supply with decimals, supply discrepancy, unsupported precision, missing disclosure, contradictory claims, incompatible allocation concepts, Anchor ledger offsets, tamper-resistant follow-up context, prompt-injection text retained only as an excerpt, read-only agent policy, and rejection of private/internal URL targets and unsupported schemes. They do not call Firecrawl or Groq. The optional read-only live Devnet evidence check is run with `VOUCHVAULT_LIVE_AUDITOR_TEST=1 pnpm --filter @vouchvault/web exec vitest run src/lib/auditor/solana.live.test.ts`.

The server integration requires valid `FIRECRAWL_API_KEY` and `GROQ_API_KEY`; those credentials are not configured in the inspected workspace. Live provider behavior, timeouts/rate limits, and provider-backed browser flow therefore remain unverified here. The server-side Devnet evidence reader passed a live read-only check against the reference mint and accounts.
