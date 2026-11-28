const RETRYABLE_READS = new Set([
  "getAccountInfo",
  "getMultipleAccounts",
  "getProgramAccounts",
  "getBalance",
  "getTokenAccountBalance",
  "getTokenSupply",
  "getSignaturesForAddress",
  "getSignatureStatuses",
  "getTransaction",
  "getLatestBlockhash",
  "getSlot",
  "getTransactions",
  "getGenesisHash",
  "getBlockTime",
]);
const CACHEABLE_READS = new Set(
  [...RETRYABLE_READS].filter((method) => method !== "getLatestBlockhash"),
);
const CACHE_MS = 2_000;
const MAX_RETRIES = 2;
const inFlight = new Map<string, Promise<Response>>();
const cache = new Map<string, { expiresAt: number; response: Response }>();
let lastRateLimitNotice = 0;

function isReadRequestBody(
  body: BodyInit | null | undefined,
  methods = RETRYABLE_READS,
): body is string {
  if (typeof body !== "string") return false;
  try {
    const parsed = JSON.parse(body) as
      { method?: unknown } | Array<{ method?: unknown }>;
    const requests = Array.isArray(parsed) ? parsed : [parsed];
    return (
      requests.length > 0 &&
      requests.every(
        (request) =>
          typeof request.method === "string" && methods.has(request.method),
      )
    );
  } catch {
    return false;
  }
}

function requestFingerprint(body: string) {
  const parsed = JSON.parse(body) as
    | { id?: unknown; [key: string]: unknown }
    | Array<{ id?: unknown; [key: string]: unknown }>;
  const requests = Array.isArray(parsed) ? parsed : [parsed];
  const normalized = requests.map((request) =>
    Object.fromEntries(Object.entries(request).filter(([key]) => key !== "id")),
  );
  return JSON.stringify(Array.isArray(parsed) ? normalized : normalized[0]);
}

async function responseForRequest(response: Response, body: string) {
  const original = (await response
    .clone()
    .json()
    .catch(() => null)) as
    | { id?: unknown; [key: string]: unknown }
    | Array<{ id?: unknown; [key: string]: unknown }>
    | null;
  if (!original) return response.clone();
  const requestBody = JSON.parse(body) as
    { id?: unknown } | Array<{ id?: unknown }>;
  const requestIds = (
    Array.isArray(requestBody) ? requestBody : [requestBody]
  ).map((request) => request.id);
  const responses = Array.isArray(original) ? original : [original];
  const aligned = responses.map((item, index) => ({
    ...item,
    id: requestIds[index],
  }));
  return new Response(
    JSON.stringify(Array.isArray(original) ? aligned : aligned[0]),
    {
      status: response.status,
      statusText: response.statusText,
      headers: response.headers,
    },
  );
}

function announceRateLimit() {
  if (
    typeof window === "undefined" ||
    Date.now() - lastRateLimitNotice < 30_000
  )
    return;
  lastRateLimitNotice = Date.now();
  window.dispatchEvent(new CustomEvent("vouchvault:rpc-delayed"));
}

function retryDelay(response: Response | null, attempt: number) {
  const retryAfter = response?.headers.get("retry-after");
  const seconds = retryAfter ? Number(retryAfter) : NaN;
  const dateDelay =
    retryAfter && !Number.isFinite(seconds)
      ? Date.parse(retryAfter) - Date.now()
      : 0;
  const serverDelay = Number.isFinite(seconds)
    ? Math.max(0, seconds * 1000)
    : Math.max(0, dateDelay);
  return Math.min(
    4_000,
    Math.max(serverDelay, 250 * 2 ** attempt) + Math.random() * 250,
  );
}

async function perform(
  input: RequestInfo | URL,
  init?: RequestInit,
): Promise<Response> {
  const method = init?.method?.toUpperCase() ?? "GET";
  const retryable = method === "POST" && isReadRequestBody(init?.body);
  for (let attempt = 0; ; attempt++) {
    let response: Response | null = null;
    try {
      response = await fetch(input, {
        ...init,
        signal: AbortSignal.timeout(15_000),
      });
    } catch (error) {
      if (!retryable || attempt >= MAX_RETRIES)
        throw new Error(
          "The Devnet RPC is temporarily unavailable. Try again shortly.",
          { cause: error },
        );
      await new Promise((resolve) =>
        setTimeout(resolve, retryDelay(null, attempt)),
      );
      continue;
    }
    if (response.status !== 429 && response.status < 500) {
      if (!response.ok)
        throw new Error(
          `The Devnet RPC rejected this request (HTTP ${response.status}).`,
        );
      try {
        const rpcBody = (await response.clone().json()) as
          | { error?: { code?: number; message?: string } }
          | Array<{ error?: { code?: number; message?: string } }>;
        const errors = (Array.isArray(rpcBody) ? rpcBody : [rpcBody]).flatMap(
          (item) => (item.error ? [item.error] : []),
        );
        if (errors.length) {
          if (
            errors.some((rpcError) =>
              /too many requests|rate.?limit/i.test(rpcError.message ?? ""),
            )
          ) {
            announceRateLimit();
            throw new Error(
              "The Devnet RPC is temporarily delayed. Existing information may be stale.",
            );
          }
          if (errors.some((rpcError) => rpcError.code === -32602))
            throw new Error(
              "The Devnet RPC request contains an invalid account or parameter.",
            );
          throw new Error(
            "The Devnet RPC could not complete this request. Check the account and try again.",
          );
        }
      } catch (error) {
        if (
          error instanceof Error &&
          error.message.startsWith("The Devnet RPC")
        )
          throw error;
      }
      return response;
    }
    if (!retryable || attempt >= MAX_RETRIES) {
      if (response.status === 429) announceRateLimit();
      if (response.status === 429 || response.status >= 500)
        throw new Error(
          "The Devnet RPC is temporarily delayed. Existing information may be stale.",
        );
      return response;
    }
    await new Promise((resolve) =>
      setTimeout(resolve, retryDelay(response, attempt)),
    );
  }
}

/** Shares identical in-flight reads and caches only successful read responses briefly. */
export async function reliableRpcFetch(
  input: RequestInfo | URL,
  init?: RequestInit,
): Promise<Response> {
  const method = init?.method?.toUpperCase() ?? "GET";
  if (method !== "POST" || !isReadRequestBody(init?.body))
    return perform(input, init);
  const key = `${String(input)}:${requestFingerprint(init.body)}`;
  const cacheable = isReadRequestBody(init.body, CACHEABLE_READS);
  const cached = cacheable ? cache.get(key) : undefined;
  if (cached && cached.expiresAt > Date.now())
    return responseForRequest(cached.response, init.body);
  const running = inFlight.get(key);
  if (running) return responseForRequest(await running, init.body);
  const request = perform(input, init)
    .then((response) => {
      if (response.ok && cacheable) {
        if (cache.size > 256) {
          for (const [cacheKey, entry] of cache)
            if (entry.expiresAt <= Date.now()) cache.delete(cacheKey);
          while (cache.size > 256) cache.delete(cache.keys().next().value!);
        }
        cache.set(key, {
          expiresAt: Date.now() + CACHE_MS,
          response: response.clone(),
        });
      }
      return response;
    })
    .finally(() => inFlight.delete(key));
  inFlight.set(key, request);
  return responseForRequest(await request, init.body);
}
