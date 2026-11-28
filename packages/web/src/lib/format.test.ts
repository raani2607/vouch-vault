import { describe, expect, it } from "vitest";
import { BUCKET_METADATA } from "./format";

describe("allocation labels", () => {
  it("keeps startup, community, and locked labels as ordinary React text", () => {
    const labels = BUCKET_METADATA.map(
      ({ label, shortLabel }) => `${label} ${shortLabel}`,
    );
    expect(labels).toEqual([
      "Market inventory Market",
      "Startup reserve Startup",
      "Community reserve Community",
      "Locked reserve Locked",
    ]);
    expect(labels.join(" ")).not.toMatch(/&#x[0-9a-f]+;/i);
  });
});
