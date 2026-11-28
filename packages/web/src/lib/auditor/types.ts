export type ClaimCategory =
  | "total_supply"
  | "allocation"
  | "mint_authority"
  | "freeze_authority"
  | "vesting_duration"
  | "vesting_cliff"
  | "vesting_start";

export type PublicClaim = {
  category: ClaimCategory;
  label: string;
  value: string | number | null;
  unit: string | null;
  excerpt: string;
  confidence: number;
  ambiguity: string | null;
  sourceUrl: string;
  pageTitle: string;
  extractedAt: string;
};

export type OnchainEvidence = {
  cluster: "devnet";
  observedAt: string;
  mintAddress: string;
  decimals: number;
  supplyBaseUnits: string;
  mintAuthority: string | null;
  freezeAuthority: string | null;
  startup?: {
    address: string;
    state: string;
    ledgerAddress: string;
    declaredSupplyBaseUnits: string;
    allocationsBaseUnits: Record<string, string>;
    distributedBaseUnits: Record<string, string>;
    vaults: Array<{ address: string; amountBaseUnits: string }>;
  };
  explorerUrl: string;
};

export type FindingStatus = "MATCH" | "DISCREPANCY" | "UNVERIFIABLE" | "NOT_DISCLOSED";
export type Finding = {
  claim: string;
  publishedValue: string | number | null;
  onchainValue: string | null;
  status: FindingStatus;
  explanation: string;
  source: { url: string; title: string; excerpt: string } | null;
  evidence: { url: string; label: string } | null;
  observedAt: string;
};
