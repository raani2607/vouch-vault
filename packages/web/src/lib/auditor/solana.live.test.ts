import { describe, expect, it } from "vitest";
import { getEvidence } from "./solana";

describe.skipIf(process.env.VOUCHVAULT_LIVE_AUDITOR_TEST !== "1")("live read-only Auditor evidence", () => {
  it("reads the reference Devnet mint and linked allocation accounts", async () => {
    const evidence = await getEvidence("Dwm8jCcQCTdewECYSm2uMZ831XZcDHFYKcoJinv7zCFV");
    expect(evidence.cluster).toBe("devnet");
    expect(evidence.supplyBaseUnits).toBe("1000000");
    expect(evidence.decimals).toBe(6);
    expect(evidence.mintAuthority).toBeNull();
    expect(evidence.freezeAuthority).toBeNull();
    expect(evidence.startup?.address).toBe("FD9pYMVGvddNJwUDHWscGWN9g5UWcoLcyf9gySRUVpA8");
    expect(evidence.startup?.state).toBe("finalized");
    expect(evidence.startup?.vaults.map((vault) => vault.amountBaseUnits)).toEqual(["75000", "100000", "100000", "100000"]);
    expect(Object.values(evidence.startup!.allocationsBaseUnits).reduce((sum, amount) => sum + BigInt(amount), 0n)).toBe(1_000_000n);
  }, 30_000);
});
