# Browser acceptance evidence

Playwright MCP could not connect to Chrome's remote-debugging endpoint (`ECONNREFUSED` on port 9222), and CUA reported its browser host unavailable. Acceptance continued using installed headless Chrome through DevTools Protocol against the local Next.js server.

- Home page loaded and rendered overview, navigation, and the `Select Wallet` entry point.
- Auditor tab was the second visible workspace tab and rendered the website/mint/prompt form.
- At 390×844, document width was 390px (no horizontal overflow).
- Submitting an investigation with provider keys absent returned the expected HTTP 503 setup message naming `FIRECRAWL_API_KEY` and `GROQ_API_KEY`; no mock finding was shown.
- Screenshot: `auditor-mobile.png`.
- The existing public activity panel displayed a Devnet RPC rate-limit error (`Too many requests for a specific RPC call`) during this browser run. Reference account details did not load in the UI, so prior independent RPC documentation is not presented as this UI run's success.

Live Firecrawl/Groq research, provider-backed follow-up, evidence navigation, and wallet connection remain unverified because provider credentials and a wallet session are not configured.
