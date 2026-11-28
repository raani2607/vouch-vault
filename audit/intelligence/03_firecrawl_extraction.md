# Firecrawl extraction and provenance

The server calls official Firecrawl API v2 `POST https://api.firecrawl.dev/v2/scrape` with a structured JSON schema for supply, allocations, authorities and vesting statements. Each extracted field is validated and retains page source URL/title, timestamp, excerpt, confidence, units and ambiguity. One URL per investigation is currently supported. The API key is only read by server route code.

Current Firecrawl docs deprecate the older `/extract` endpoint; this implementation uses v2 scrape JSON extraction. See [Firecrawl v2 scrape API](https://docs.firecrawl.dev/api-reference/endpoint/scrape) and [Firecrawl extraction migration note](https://docs.firecrawl.dev/features/extract).

Prompt injection in scraped text is treated as untrusted source data. URL checks reject local/private targets before calling Firecrawl. Live extraction has not been tested because `FIRECRAWL_API_KEY` is not configured in the app environment. CLI authentication is separate from server configuration.
