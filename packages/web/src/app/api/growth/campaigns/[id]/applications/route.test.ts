import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  db: vi.fn(),
  session: vi.fn(),
  sameOrigin: vi.fn(),
  readGrowthCampaign: vi.fn(),
  stateName: vi.fn(),
}));

vi.mock("@/lib/growth-auth.server", () => ({
  growthServerDb: mocks.db,
  requireGrowthWalletSession: mocks.session,
  sameOrigin: mocks.sameOrigin,
}));
vi.mock("@/lib/growth-chain.server", () => ({
  readGrowthCampaign: mocks.readGrowthCampaign,
  stateName: mocks.stateName,
}));

import {
  GET as getApplications,
  PATCH as reviewApplication,
} from "./route";
import { POST as submitProposal } from "../proposals/route";

const startup = "StartupWallet1111111111111111111111111111111";
const creator = "CreatorWallet1111111111111111111111111111111";
const campaignPda = "Campaign1111111111111111111111111111111111";
const campaignRow = {
  id: "campaign-row-1",
  campaign_pda: campaignPda,
  startup_wallet: startup,
  visibility: "public",
  publication_status: "published",
};

describe("Growth campaign applications and authorization", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.sameOrigin.mockReturnValue(true);
    mocks.session.mockResolvedValue({ wallet: creator });
  });

  it("scopes creator application reads to the requested campaign and verified wallet", async () => {
    mocks.db.mockImplementation(async (path: string) => {
      if (path.includes("growth_campaigns?")) return [campaignRow];
      if (path.includes("growth_creator_applications?"))
        return [
          {
            id: "application-1",
            campaign_id: "campaign-row-1",
            creator_wallet: creator,
            application_state: "pending",
          },
        ];
      return [];
    });
    const response = await getApplications(
      new Request(`https://vouchvault.example/api/growth/campaigns/${campaignPda}/applications`),
      { params: Promise.resolve({ id: campaignPda }) },
    );
    expect(response.status).toBe(200);
    const query = mocks.db.mock.calls.find((call) =>
      String(call[0]).includes("growth_creator_applications?"),
    )?.[0] as string;
    expect(query).toContain("campaign_id=eq.campaign-row-1");
    expect(query).toContain(`creator_wallet=eq.${encodeURIComponent(creator)}`);
  });

  it("denies review decisions from a wallet that does not own the campaign", async () => {
    mocks.db.mockResolvedValueOnce([campaignRow]);
    const response = await reviewApplication(
      new Request(`https://vouchvault.example/api/growth/campaigns/${campaignPda}/applications`, {
        method: "PATCH",
        headers: { origin: "https://vouchvault.example", "content-type": "application/json" },
        body: JSON.stringify({ creatorWallet: creator, decision: "approved" }),
      }),
      { params: Promise.resolve({ id: campaignPda }) },
    );
    expect(response.status).toBe(403);
    expect(mocks.readGrowthCampaign).not.toHaveBeenCalled();
    expect(mocks.db).toHaveBeenCalledTimes(1);
  });

  it("requires an approved campaign application before proposal persistence", async () => {
    mocks.db.mockImplementation(async (path: string) => {
      if (path.includes("growth_campaigns?")) return [campaignRow];
      if (path.includes("growth_creator_applications?")) return [];
      return [];
    });
    const response = await submitProposal(
      new Request(`https://vouchvault.example/api/growth/campaigns/${campaignPda}/proposals`, {
        method: "POST",
        headers: { origin: "https://vouchvault.example", "content-type": "application/json" },
        body: JSON.stringify({ content: "Plan", deliverables: { post: 1 }, terms: {} }),
      }),
      { params: Promise.resolve({ id: campaignPda }) },
    );
    expect(response.status).toBe(403);
    expect(mocks.readGrowthCampaign).not.toHaveBeenCalled();
    expect(mocks.db).toHaveBeenCalledTimes(2);
  });
});
