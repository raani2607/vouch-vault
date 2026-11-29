import { describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import {
  isPublicAddress,
  retrieveEvidence,
  validateEvidenceUrl,
} from "./growth-evidence-fetch.server";

describe("Growth evidence URL policy", () => {
  it("accepts canonical public HTTPS URLs and strips fragments", () => {
    expect(
      validateEvidenceUrl("https://example.com/post#section").toString(),
    ).toBe("https://example.com/post");
  });

  it.each([
    "http://example.com/",
    "https://localhost/",
    "https://service.local/",
    "https://127.0.0.1/",
    "https://10.1.2.3/",
    "https://169.254.169.254/latest/meta-data/",
    "https://[::1]/",
    "https://[fc00::1]/",
    "https://example.com:8443/",
    "https://user:pass@example.com/",
  ])("rejects restricted destination %s", (url) => {
    expect(() => validateEvidenceUrl(url)).toThrow();
  });

  it("rejects private, link-local, reserved and mapped private addresses", () => {
    for (const address of [
      "0.0.0.0",
      "10.0.0.1",
      "100.64.0.1",
      "127.0.0.1",
      "169.254.1.1",
      "172.16.1.1",
      "192.168.1.1",
      "198.51.100.4",
      "203.0.113.8",
      "224.0.0.1",
      "::1",
      "fc00::1",
      "fe80::1",
      "::ffff:127.0.0.1",
    ]) {
      expect(isPublicAddress(address), address).toBe(false);
    }
    expect(isPublicAddress("8.8.8.8")).toBe(true);
  });

  it("revalidates each redirect and records the canonical final URL and hash", async () => {
    const requested: string[] = [];
    const resolved: string[] = [];
    const result = await retrieveEvidence("https://example.com/start", {
      resolve: async (hostname) => {
        resolved.push(hostname);
        return { address: "8.8.8.8", family: 4 };
      },
      request: async (url) => {
        requested.push(url.toString());
        return requested.length === 1
          ? { status: 302, headers: { location: "/final" }, body: Buffer.alloc(0) }
          : { status: 200, headers: { "content-type": "text/plain; charset=utf-8" }, body: Buffer.from("deliverable") };
      },
    });
    expect(requested).toEqual(["https://example.com/start", "https://example.com/final"]);
    expect(resolved).toEqual(["example.com", "example.com"]);
    expect(result.canonicalUrl).toBe("https://example.com/final");
    expect(result.extractedText).toBe("deliverable");
    expect(result.contentHash).toBe("52b17ce40d15aaf61d2c4658048e50797ef60a077f1d0dbaf1b9d8dff3dc9461");
  });

  it("blocks a redirect to a private network address", async () => {
    const request = vi.fn(async () => ({
      status: 302,
      headers: { location: "https://169.254.169.254/latest/meta-data/" },
      body: Buffer.alloc(0),
    }));
    await expect(retrieveEvidence("https://example.com/", {
      resolve: async () => ({ address: "8.8.8.8", family: 4 }),
      request,
    })).rejects.toThrow(/not public/i);
    expect(request).toHaveBeenCalledTimes(1);
  });

  it("blocks a DNS rebinding result before issuing the redirected request", async () => {
    let lookups = 0;
    const request = vi.fn(async () => ({
      status: 302,
      headers: { location: "/second" },
      body: Buffer.alloc(0),
    }));
    await expect(retrieveEvidence("https://example.com/", {
      resolve: async () => ({
        address: ++lookups === 1 ? "8.8.8.8" : "127.0.0.1",
        family: 4,
      }),
      request,
    })).rejects.toThrow(/restricted network/i);
    expect(request).toHaveBeenCalledTimes(1);
  });

  it("rejects oversized and unsupported response bodies", async () => {
    await expect(retrieveEvidence("https://example.com/", {
      resolve: async () => ({ address: "8.8.8.8", family: 4 }),
      request: async () => ({ status: 200, headers: { "content-type": "text/plain" }, body: Buffer.alloc(1_000_001) }),
    })).rejects.toThrow(/size limit/i);
    await expect(retrieveEvidence("https://example.com/", {
      resolve: async () => ({ address: "8.8.8.8", family: 4 }),
      request: async () => ({ status: 200, headers: { "content-type": "application/pdf" }, body: Buffer.from("pdf") }),
    })).rejects.toThrow(/unsupported content type/i);
  });

  it("surfaces provider timeouts without marking evidence as retrieved", async () => {
    await expect(retrieveEvidence("https://example.com/", {
      resolve: async () => ({ address: "8.8.8.8", family: 4 }),
      request: async () => { throw new Error("Evidence retrieval timed out."); },
    })).rejects.toThrow(/timed out/i);
  });
});
