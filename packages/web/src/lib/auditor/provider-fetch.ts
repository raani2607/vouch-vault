function boundedRetryAfter(response: Response) {
  const value = response.headers.get("retry-after");
  const seconds = value ? Number(value) : NaN;
  const date =
    value && !Number.isFinite(seconds) ? Date.parse(value) - Date.now() : 0;
  const milliseconds = Number.isFinite(seconds) ? seconds * 1_000 : date;
  return Math.min(5_000, Math.max(0, milliseconds));
}

/** One bounded retry for provider throttling; never retries arbitrary failures. */
export async function fetchWithProviderRetry(url: string, init: RequestInit) {
  let response = await fetch(url, init);
  if (response.status === 429) {
    await new Promise((resolve) =>
      setTimeout(resolve, boundedRetryAfter(response)),
    );
    response = await fetch(url, init);
  }
  return response;
}
