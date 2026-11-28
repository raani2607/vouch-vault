# Groq agent and tool security

Implemented through Groq's server API with a configurable `GROQ_MODEL`, bounded output token count, 15-second per-request timeout, at most three model turns, and at most three tool calls per turn. The only tool functions are current read-only evidence retrieval for the requested mint, deterministic comparison, and Devnet signature status retrieval after signature validation. No wallet/signing, transfer, arbitrary URL, shell, SQL, or contract-write capability is exposed.

The system prompt labels all scraped and user content untrusted and says deterministic findings are final. Follow-up requests accept bounded questions, revalidate source URLs, re-read RPC and recompute findings. Groq API behavior and tool-calling were not live-tested because `GROQ_API_KEY` is not configured.

See [Groq local tool calling](https://console.groq.com/docs/tool-use/local-tool-calling) and [tool-use overview](https://console.groq.com/docs/tool-use/overview).
