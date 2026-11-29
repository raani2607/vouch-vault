import { generateKeyPairSync, sign } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PublicKey } from "@solana/web3.js";

vi.mock("server-only", () => ({}));

import {
  authenticateWallet,
  createWalletChallenge,
  getGrowthWalletSession,
} from "./growth-auth.server";
import { POST as createChallengeRoute } from "../app/api/growth/auth/challenge/route";

describe("Growth wallet challenge and server session", () => {
  const secret = "Vv-test-session-secret-32-bytes!";
  let challengeRow: Record<string, unknown> | null;
  let sessionRow: Record<string, unknown> | null;
  let rateAllowed: boolean;
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    vi.stubEnv("SUPABASE_URL", "https://supabase.test");
    vi.stubEnv("SUPABASE_SECRET_KEY", "");
    vi.stubEnv(
      "SUPABASE_SERVICE_ROLE_KEY",
      `header.${Buffer.from(JSON.stringify({ role: "service_role" })).toString("base64url")}.signature`,
    );
    vi.stubEnv("VOUCHVAULT_SESSION_SECRET", secret);
    vi.stubEnv("NEXT_PUBLIC_VOUCHVAULT_CLUSTER", "devnet");
    challengeRow = null;
    sessionRow = null;
    rateAllowed = true;
    fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = new URL(input.toString());
      const method = init?.method ?? "GET";
      if (url.pathname.endsWith("/rpc/consume_growth_rate_limit"))
        return Response.json(rateAllowed);
      if (url.pathname.endsWith("/wallet_challenges") && method === "POST") {
        challengeRow = JSON.parse(String(init?.body));
        return new Response(null, { status: 201 });
      }
      if (url.pathname.endsWith("/wallet_challenges") && method === "GET") {
        const walletMatches =
          url.searchParams.get("wallet") === `eq.${challengeRow?.wallet}`;
        return Response.json(
          walletMatches && !challengeRow?.used_at && challengeRow
            ? [challengeRow]
            : [],
        );
      }
      if (url.pathname.endsWith("/wallet_challenges") && method === "PATCH") {
        if (!challengeRow || challengeRow.used_at) return Response.json([]);
        const updatedRow = {
          ...challengeRow,
          ...JSON.parse(String(init?.body)),
        } as Record<string, unknown>;
        challengeRow = updatedRow;
        return Response.json([{ nonce_hash: updatedRow.nonce_hash }]);
      }
      if (url.pathname.endsWith("/wallet_sessions") && method === "POST") {
        sessionRow = JSON.parse(String(init?.body));
        return new Response(null, { status: 201 });
      }
      if (url.pathname.endsWith("/wallet_sessions") && method === "GET")
        return Response.json(
          sessionRow &&
            new Date(String(sessionRow.expires_at)).getTime() > Date.now()
            ? [{ wallet: sessionRow.wallet, expires_at: sessionRow.expires_at }]
            : [],
        );
      return new Response(null, { status: 204 });
    });
    vi.stubGlobal("fetch", fetchMock);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("issues a domain-bound nonce, accepts a valid signature once and returns an active session", async () => {
    const pair = generateKeyPairSync("ed25519");
    const wallet = new PublicKey(
      pair.publicKey.export({ format: "der", type: "spki" }).subarray(-32),
    ).toBase58();
    const request = new Request(
      "https://vouch-vault-beta.vercel.app/api/growth/auth/challenge",
      {
        method: "POST",
        headers: { origin: "https://vouch-vault-beta.vercel.app" },
      },
    );
    const challenge = await createWalletChallenge(request, wallet);
    expect(challenge.message).toContain("Domain: vouch-vault-beta.vercel.app");
    expect(challenge.message).toContain("Cluster: devnet");
    expect(
      new Date(challenge.expiresAt).getTime() - Date.now(),
    ).toBeLessThanOrEqual(5 * 60_000);
    const signature = sign(
      null,
      Buffer.from(challenge.message),
      pair.privateKey,
    ).toString("base64url");
    const session = await authenticateWallet(
      request,
      wallet,
      challenge.nonce,
      signature,
    );
    expect(session.wallet).toBe(wallet);
    expect(session.expiresAt.getTime() - Date.now()).toBeLessThanOrEqual(
      60 * 60_000,
    );

    const cookieRequest = new Request(request.url, {
      headers: { cookie: `vv_growth_session=${session.cookieValue}` },
    });
    expect(await getGrowthWalletSession(cookieRequest)).toMatchObject({
      wallet,
    });
    await expect(
      authenticateWallet(request, wallet, challenge.nonce, signature),
    ).rejects.toThrow(/invalid, expired|already been used/);
  });

  it("rejects a replay, a changed signed message and a failed rate limit", async () => {
    const first = generateKeyPairSync("ed25519");
    const other = generateKeyPairSync("ed25519");
    const wallet = new PublicKey(
      first.publicKey.export({ format: "der", type: "spki" }).subarray(-32),
    ).toBase58();
    const otherWallet = new PublicKey(
      other.publicKey.export({ format: "der", type: "spki" }).subarray(-32),
    ).toBase58();
    const request = new Request(
      "https://vouch-vault-beta.vercel.app/api/growth/auth/challenge",
      {
        headers: { origin: "https://vouch-vault-beta.vercel.app" },
      },
    );
    const challenge = await createWalletChallenge(request, wallet);
    const forged = sign(
      null,
      Buffer.from(`${challenge.message} altered`),
      first.privateKey,
    ).toString("base64url");
    await expect(
      authenticateWallet(request, wallet, challenge.nonce, forged),
    ).rejects.toThrow(/did not verify/);
    await expect(
      authenticateWallet(request, otherWallet, challenge.nonce, forged),
    ).rejects.toThrow(/invalid, expired/);
    rateAllowed = false;
    await expect(createWalletChallenge(request, wallet)).rejects.toThrow(
      /Too many wallet challenges/,
    );
  });

  it("treats expired sessions as unauthenticated", async () => {
    const pair = generateKeyPairSync("ed25519");
    const wallet = new PublicKey(
      pair.publicKey.export({ format: "der", type: "spki" }).subarray(-32),
    ).toBase58();
    const challengeRequest = new Request(
      "https://vouch-vault-beta.vercel.app/api/growth/auth/challenge",
      {
        headers: { origin: "https://vouch-vault-beta.vercel.app" },
      },
    );
    const challenge = await createWalletChallenge(challengeRequest, wallet);
    const signature = sign(
      null,
      Buffer.from(challenge.message),
      pair.privateKey,
    ).toString("base64url");
    const session = await authenticateWallet(
      challengeRequest,
      wallet,
      challenge.nonce,
      signature,
    );
    sessionRow = {
      ...sessionRow,
      expires_at: new Date(Date.now() - 1000).toISOString(),
    };
    const result = await getGrowthWalletSession(
      new Request(
        "https://vouch-vault-beta.vercel.app/api/growth/auth/session",
        {
          headers: { cookie: `vv_growth_session=${session.cookieValue}` },
        },
      ),
    );
    expect(result).toBeNull();
  });

  it("rejects cross-origin challenge requests as CSRF", async () => {
    const response = await createChallengeRoute(
      new Request(
        "https://vouch-vault-beta.vercel.app/api/growth/auth/challenge",
        {
          method: "POST",
          headers: {
            origin: "https://attacker.example",
            "content-type": "application/json",
          },
          body: JSON.stringify({ wallet: "11111111111111111111111111111111" }),
        },
      ),
    );
    expect(response.status).toBe(403);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("rejects publishable keys and weak development session secrets for privileged auth", async () => {
    const request = new Request(
      "https://vouch-vault-beta.vercel.app/api/growth/auth/challenge",
      {
        headers: { origin: "https://vouch-vault-beta.vercel.app" },
      },
    );
    vi.stubEnv("SUPABASE_SECRET_KEY", "sb_publishable_not-a-server-key");
    await expect(
      createWalletChallenge(request, "11111111111111111111111111111111"),
    ).rejects.toThrow(/not configured/);
    vi.stubEnv("SUPABASE_SECRET_KEY", "");
    vi.stubEnv(
      "VOUCHVAULT_SESSION_SECRET",
      "development-secret-placeholder-value-123456",
    );
    await expect(
      createWalletChallenge(request, "11111111111111111111111111111111"),
    ).rejects.toThrow(/not configured/);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
