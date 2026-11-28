import { afterEach, describe, expect, it, vi } from "vitest";
import { reliableRpcFetch } from "./rpc-fetch";

afterEach(() => vi.unstubAllGlobals());

describe("read-only RPC resilience", () => {
  it("retries a throttled account read and returns the recovered response", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response("{}", { status: 429, headers: { "retry-after": "0" } }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ result: { value: 9 } }), { status: 200 }),
      );
    vi.stubGlobal("fetch", fetchMock);

    const response = await reliableRpcFetch("https://rpc.example", {
      method: "POST",
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: "retry-test",
        method: "getBalance",
        params: [],
      }),
    });

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      id: "retry-test",
      result: { value: 9 },
    });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("retries batched read-only transaction lookups", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response("{}", { status: 429 }))
      .mockResolvedValueOnce(
        new Response(JSON.stringify([{ result: null }]), { status: 200 }),
      );
    vi.stubGlobal("fetch", fetchMock);
    const response = await reliableRpcFetch("https://rpc.example", {
      method: "POST",
      body: JSON.stringify([
        {
          jsonrpc: "2.0",
          id: 1,
          method: "getTransaction",
          params: ["read-only"],
        },
      ]),
    });
    expect(response.status).toBe(200);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("shares account reads with different RPC ids and restores each response id", async () => {
    const fetchMock = vi.fn(
      () =>
        new Promise<Response>((resolve) =>
          setTimeout(
            () =>
              resolve(
                new Response(
                  JSON.stringify({
                    jsonrpc: "2.0",
                    id: "first",
                    result: { value: 9 },
                  }),
                  { status: 200 },
                ),
              ),
            20,
          ),
        ),
    );
    vi.stubGlobal("fetch", fetchMock);
    const request = (id: string) =>
      reliableRpcFetch("https://rpc.example", {
        method: "POST",
        body: JSON.stringify({
          jsonrpc: "2.0",
          id,
          method: "getAccountInfo",
          params: ["same-account", { commitment: "confirmed" }],
        }),
      });
    const [first, second] = await Promise.all([
      request("first"),
      request("second"),
    ]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect((await first.json()).id).toBe("first");
    expect((await second.json()).id).toBe("second");
    expect((await (await request("cached")).json()).id).toBe("cached");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("does not retry transactions or expose RPC error payloads", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          jsonrpc: "2.0",
          id: 1,
          error: { code: -32602, message: "raw provider detail" },
        }),
        { status: 200 },
      ),
    );
    vi.stubGlobal("fetch", fetchMock);
    await expect(
      reliableRpcFetch("https://rpc.example", {
        method: "POST",
        body: JSON.stringify({
          jsonrpc: "2.0",
          id: 1,
          method: "getAccountInfo",
          params: [],
        }),
      }),
    ).rejects.toThrow("invalid account or parameter");
    expect(fetchMock).toHaveBeenCalledTimes(1);

    fetchMock.mockClear();
    fetchMock.mockResolvedValueOnce(new Response("{}", { status: 429 }));
    await expect(
      reliableRpcFetch("https://rpc.example", {
        method: "POST",
        body: JSON.stringify({
          jsonrpc: "2.0",
          id: 2,
          method: "sendTransaction",
          params: [],
        }),
      }),
    ).rejects.toThrow("temporarily delayed");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("classifies provider throttling returned inside an HTTP 200 JSON-RPC body", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            jsonrpc: "2.0",
            id: 1,
            error: {
              code: -32005,
              message: "Too many requests for a specific RPC call",
            },
          }),
          { status: 200 },
        ),
      ),
    );
    await expect(
      reliableRpcFetch("https://rpc.example", {
        method: "POST",
        body: JSON.stringify({
          jsonrpc: "2.0",
          id: 1,
          method: "getSignaturesForAddress",
          params: ["public-account"],
        }),
      }),
    ).rejects.toThrow("temporarily delayed");
  });
});
