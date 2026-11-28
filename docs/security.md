# Security notes

- Existing wallet workflows remain browser-to-wallet and browser-to-RPC. The Auditor only reads public data and never receives a wallet or signer.
- `FIRECRAWL_API_KEY` and `GROQ_API_KEY` are read only in Node.js route code. Never expose them through `NEXT_PUBLIC_` variables.
- The Firecrawl URL is restricted to HTTP(S), rejects embedded credentials, private/loopback IPs and local hostnames, and is length-bounded. Its remote fetch may follow redirects; Firecrawl's own SSRF controls remain part of the trust boundary.
- Scraped content is untrusted data. It is stored only as source excerpts and passed to Groq in a system prompt that identifies it as untrusted. Groq has a fixed local tool allowlist and a bounded loop; all tools are read-only.
- Deterministic verification executes in application code. Groq output is separate and cannot write or override finding statuses.
- Tool arguments and extracted claims are schema-checked. Follow-up requests authenticate the original report claims with a server HMAC, then re-fetch current Devnet evidence and recompute findings; browser edits invalidate the token.
- No Supabase service key, wallet private key, seed phrase, or signing material is used.
- API calls have timeouts, prompt and body length bounds, claim count bounds, and no-store responses. There is no user authentication or per-user rate limiter in this prototype; deploy behind platform-level rate limits before public high-volume use.

This is an implementation threat review, not an independent security audit.
