import "server-only";

import { createHash } from "node:crypto";
import { request as httpsRequest } from "node:https";
import { isIP } from "node:net";
import { lookup } from "node:dns/promises";
import type { IncomingHttpHeaders } from "node:http";

const MAX_BYTES = 1_000_000;
const MAX_REDIRECTS = 3;
const TOTAL_TIMEOUT_MS = 8_000;
const DNS_TIMEOUT_MS = 2_000;

function ipv4Public(address: string) {
  const parts = address.split(".").map(Number);
  if (
    parts.length !== 4 ||
    parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)
  )
    return false;
  const [a, b] = parts;
  return !(
    a === 0 ||
    a === 10 ||
    a === 127 ||
    a >= 224 ||
    (a === 100 && b >= 64 && b <= 127) ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    (a === 192 && b === 0) ||
    (a === 192 && b === 2) ||
    (a === 192 && b === 88 && parts[2] === 99) ||
    (a === 198 && (b === 18 || b === 19 || b === 51)) ||
    (a === 203 && b === 0) ||
    (a === 198 && b === 51)
  );
}

function ipv6Public(address: string) {
  const normalized = address.toLowerCase().split("%", 1)[0];
  if (normalized.startsWith("::ffff:")) return ipv4Public(normalized.slice(7));
  // Only globally routable 2000::/3 unicast space is accepted. Exclude
  // documentation, 6to4, benchmarking, ORCHID, and special protocol blocks.
  const first = Number.parseInt(normalized.split(":")[0] || "0", 16);
  if ((first & 0xe000) !== 0x2000) return false;
  const second = Number.parseInt(normalized.split(":")[1] || "0", 16);
  return (
    !(first === 0x2001 && second <= 0x01ff) && !normalized.startsWith("2002:")
  );
}

export function isPublicAddress(address: string) {
  const version = isIP(address);
  return version === 4
    ? ipv4Public(address)
    : version === 6
      ? ipv6Public(address)
      : false;
}

export type EvidenceResolvedAddress = { address: string; family: number };
export type EvidenceHttpResponse = {
  status: number;
  headers: { location?: string; "content-type"?: string };
  body: Buffer;
};
export type EvidenceRetrievalDependencies = {
  resolve: (hostname: string) => Promise<EvidenceResolvedAddress>;
  request: (
    url: URL,
    pinned: EvidenceResolvedAddress,
    deadline: number,
  ) => Promise<EvidenceHttpResponse>;
};

export function validateEvidenceUrl(value: string) {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new Error("Evidence URL is invalid.");
  }
  if (
    url.protocol !== "https:" ||
    url.username ||
    url.password ||
    (url.port && url.port !== "443")
  )
    throw new Error(
      "Evidence must use a public HTTPS URL on the standard port.",
    );
  const hostname = url.hostname.replace(/^\[|\]$/g, "");
  if (
    hostname.endsWith(".") ||
    hostname === "localhost" ||
    hostname.endsWith(".localhost") ||
    hostname.endsWith(".local")
  )
    throw new Error("Evidence URL destination is not public.");
  if (isIP(hostname) && !isPublicAddress(hostname))
    throw new Error("Evidence URL destination is not public.");
  url.hash = "";
  return url;
}

async function publicLookup(hostname: string) {
  if (isIP(hostname)) {
    if (!isPublicAddress(hostname))
      throw new Error("Evidence URL destination is not public.");
    return { address: hostname, family: isIP(hostname) };
  }
  let timer: ReturnType<typeof setTimeout> | undefined;
  const records = await Promise.race([
    lookup(hostname, { all: true, verbatim: true }),
    new Promise<never>((_resolve, reject) => {
      timer = setTimeout(
        () => reject(new Error("Evidence destination DNS lookup timed out.")),
        DNS_TIMEOUT_MS,
      );
    }),
  ]).finally(() => {
    if (timer) clearTimeout(timer);
  });
  if (
    !records.length ||
    records.some((record) => !isPublicAddress(record.address))
  )
    throw new Error(
      "Evidence URL resolves to a restricted network destination.",
    );
  return records[0];
}

function fetchOnce(
  url: URL,
  pinned: { address: string; family: number },
  deadline: number,
) {
  return new Promise<{
    status: number;
    headers: IncomingHttpHeaders;
    body: Buffer;
  }>((resolve, reject) => {
    const request = httpsRequest(
      url,
      {
        method: "GET",
        agent: false,
        lookup: (_hostname, _options, callback) =>
          callback(null, pinned.address, pinned.family),
        headers: {
          "User-Agent": "VouchVault-Evidence/1.0",
          Accept: "text/html,text/plain,application/xhtml+xml",
        },
        timeout: Math.max(1, deadline - Date.now()),
      },
      (response) => {
        const chunks: Buffer[] = [];
        let length = 0;
        response.on("data", (chunk: Buffer | string) => {
          const bytes = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
          length += bytes.length;
          if (length > MAX_BYTES) {
            request.destroy(
              new Error("Evidence page exceeded the retrieval size limit."),
            );
            return;
          }
          chunks.push(bytes);
        });
        response.on("end", () =>
          resolve({
            status: response.statusCode ?? 0,
            headers: response.headers,
            body: Buffer.concat(chunks),
          }),
        );
        response.on("error", reject);
      },
    );
    request.on("timeout", () =>
      request.destroy(new Error("Evidence retrieval timed out.")),
    );
    request.on("error", reject);
    request.end();
  });
}

function extractText(contentType: string, bytes: Buffer) {
  const raw = bytes.toString("utf8");
  if (/html|xhtml/i.test(contentType)) {
    return raw
      .replace(/<(script|style|noscript)[^>]*>[\s\S]*?<\/\1>/gi, " ")
      .replace(/<[^>]+>/g, " ")
      .replace(/&nbsp;|&#160;/gi, " ")
      .replace(/&amp;/gi, "&")
      .replace(/&lt;/gi, "<")
      .replace(/&gt;/gi, ">")
      .replace(/&#(\d+);/g, (_m, n: string) => String.fromCodePoint(Number(n)))
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 20_000);
  }
  return raw.replace(/\s+/g, " ").trim().slice(0, 20_000);
}

export async function retrieveEvidence(
  value: string,
  dependencies: EvidenceRetrievalDependencies = {
    resolve: publicLookup,
    request: fetchOnce,
  },
) {
  const started = Date.now();
  let url = validateEvidenceUrl(value);
  for (let redirects = 0; redirects <= MAX_REDIRECTS; redirects += 1) {
    if (Date.now() - started >= TOTAL_TIMEOUT_MS)
      throw new Error("Evidence retrieval timed out.");
    const pinned = await dependencies.resolve(
      url.hostname.replace(/^\[|\]$/g, ""),
    );
    if (!isPublicAddress(pinned.address))
      throw new Error("Evidence URL resolves to a restricted network destination.");
    const response = await dependencies.request(
      url,
      pinned,
      started + TOTAL_TIMEOUT_MS,
    );
    if ([301, 302, 303, 307, 308].includes(response.status)) {
      if (redirects === MAX_REDIRECTS)
        throw new Error("Evidence page redirected too many times.");
      const location = response.headers.location;
      if (!location)
        throw new Error("Evidence redirect did not include a destination.");
      url = validateEvidenceUrl(new URL(location, url).toString());
      continue;
    }
    if (response.status < 200 || response.status >= 300)
      throw new Error(`Evidence page returned HTTP ${response.status}.`);
    if (response.body.length > MAX_BYTES)
      throw new Error("Evidence page exceeded the retrieval size limit.");
    const contentType = String(response.headers["content-type"] ?? "")
      .split(";", 1)[0]
      .trim()
      .toLowerCase();
    if (
      !new Set(["text/html", "application/xhtml+xml", "text/plain"]).has(
        contentType,
      )
    )
      throw new Error("Evidence page has an unsupported content type.");
    const text = extractText(contentType, response.body);
    return {
      canonicalUrl: url.toString(),
      retrievalUrl: url.toString(),
      retrievedAt: new Date().toISOString(),
      contentHash: createHash("sha256").update(response.body).digest("hex"),
      extractedText: text,
      contentType,
      byteLength: response.body.length,
    };
  }
  throw new Error("Evidence retrieval failed.");
}
