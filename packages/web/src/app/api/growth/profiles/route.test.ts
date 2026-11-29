import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  db: vi.fn(),
  session: vi.fn(),
  sameOrigin: vi.fn(),
}));

vi.mock("@/lib/growth-auth.server", () => ({
  growthServerDb: mocks.db,
  requireGrowthWalletSession: mocks.session,
  sameOrigin: mocks.sameOrigin,
}));

import { GET, POST } from "./route";
import { GET as getPublicProfile } from "./[wallet]/route";

const wallet = "11111111111111111111111111111111";
const otherWallet = "Vote111111111111111111111111111111111111111";

describe("Growth wallet profiles", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.session.mockResolvedValue({ wallet });
    mocks.sameOrigin.mockReturnValue(true);
  });

  it("derives profile ownership from the verified session, not request JSON", async () => {
    mocks.db.mockImplementation(async (_path: string, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body));
      return [{ id: "profile-1", owner_wallet: body.owner_wallet, display_name: body.display_name }];
    });
    const response = await POST(new Request("https://vouchvault.example/api/growth/profiles", {
      method: "POST",
      headers: { origin: "https://vouchvault.example", "content-type": "application/json" },
      body: JSON.stringify({ role: "creator", owner_wallet: otherWallet, displayName: "Verified Creator", description: "" }),
    }));
    expect(response.status).toBe(201);
    expect(await response.json()).toMatchObject({ profile: { owner_wallet: wallet } });
    expect(mocks.db.mock.calls[0][1]?.body).toContain(wallet);
    expect(mocks.db.mock.calls[0][1]?.body).not.toContain(otherWallet);
  });

  it("scopes private profile reads to the authenticated wallet", async () => {
    mocks.db.mockResolvedValueOnce([{ owner_wallet: wallet, display_name: "Private startup" }]).mockResolvedValueOnce([]);
    const response = await GET(new Request("https://vouchvault.example/api/growth/profiles"));
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ startup: { owner_wallet: wallet }, creator: null });
    for (const [query] of mocks.db.mock.calls) expect(query).toContain(`owner_wallet=eq.${encodeURIComponent(wallet)}`);
  });

  it("returns only the deliberate public profile fields", async () => {
    mocks.db.mockResolvedValueOnce([]).mockResolvedValueOnce([{ owner_wallet: wallet, display_name: "Public creator" }]);
    const response = await getPublicProfile(new Request(`https://vouchvault.example/api/growth/profiles/${wallet}`), {
      params: Promise.resolve({ wallet }),
    });
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.creator.display_name).toBe("Public creator");
    expect(body.creator).not.toHaveProperty("payout_wallet");
    expect(body.creator).not.toHaveProperty("owner_email");
    expect(mocks.db.mock.calls[1][0]).not.toContain("payout_wallet");
  });
});
