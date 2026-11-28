import type { Finding, OnchainEvidence, PublicClaim } from "./types";

const categories = ["total_supply", "allocation", "mint_authority", "freeze_authority", "vesting_duration", "vesting_cliff", "vesting_start"] as const;
const allocationNames: Record<string, string> = {
  "market inventory": "market_inventory", "startup reserve": "startup_reserve",
  "community reserve": "community_reserve", "locked reserve": "locked_reserve",
};
const display = (base: string, decimals: number) => {
  const n = BigInt(base);
  const scale = 10n ** BigInt(decimals);
  return `${n / scale}${decimals ? `.${(n % scale).toString().padStart(decimals, "0")}` : ""}`;
};
const explorer = (address: string) => `https://explorer.solana.com/address/${address}?cluster=devnet`;

function numericClaim(claim: PublicClaim, decimals: number): bigint | null {
  const unit = (claim.unit ?? "").toLowerCase();
  const percentUnit = unit === "%" || unit.includes("percent");
  const baseUnit = unit.includes("base unit") || unit.includes("smallest unit");
  if (typeof claim.value === "number") {
    const scaled = claim.value * (percentUnit ? 100 : baseUnit ? 1 : 10 ** decimals);
    if (!Number.isSafeInteger(scaled)) return null;
    return BigInt(scaled);
  }
  if (typeof claim.value !== "string") return null;
  const raw = claim.value.replaceAll(",", "").trim();
  if (!/^\d+(\.\d+)?$/.test(raw)) return null;
  const [whole, fraction = ""] = raw.split(".");
  const places = percentUnit ? 2 : baseUnit ? 0 : decimals;
  if (fraction.length > places) return null;
  return BigInt(whole) * 10n ** BigInt(places) + BigInt((fraction + "0".repeat(places)).slice(0, places) || "0");
}

export function compareClaims(claims: PublicClaim[], evidence: OnchainEvidence): Finding[] {
  return categories.flatMap<Finding>((category) => {
    const group = claims.filter((claim) => claim.category === category);
    if (!group.length) return [{ claim: category.replaceAll("_", " "), publishedValue: null, source: null, observedAt: evidence.observedAt, onchainValue: null, status: "NOT_DISCLOSED" as const, explanation: "No corresponding public commitment was extracted from the supplied sources.", evidence: null }];
    return group.map((claim) => {
    const normalizedLabel = claim.label.trim().toLowerCase();
    const contradiction = group.some((other) => other !== claim && other.label.trim().toLowerCase() === normalizedLabel && (other.value !== claim.value || other.unit !== claim.unit));
    const source = claim ? { url: claim.sourceUrl, title: claim.pageTitle, excerpt: claim.excerpt } : null;
    const base = { claim: claim.label, publishedValue: claim.value, source, observedAt: evidence.observedAt };
    if (contradiction) return { ...base, onchainValue: null, status: "UNVERIFIABLE" as const, explanation: "Conflicting published values were found for this claim; resolve the source contradiction before comparing.", evidence: null };
    if (claim.confidence < 0.65 || claim.ambiguity) return { ...base, onchainValue: null, status: "UNVERIFIABLE" as const, explanation: claim.ambiguity ?? "Extraction confidence is too low for a reliable comparison.", evidence: null };
    let observed: string | null = null;
    let matches = false;
    if (category === "total_supply") {
      observed = `${display(evidence.supplyBaseUnits, evidence.decimals)} tokens (${evidence.supplyBaseUnits} base units, ${evidence.decimals} decimals)`;
      const expected = numericClaim(claim, evidence.decimals);
      if (expected === null) return { ...base, onchainValue: observed, status: "UNVERIFIABLE" as const, explanation: "The published supply unit or precision cannot be safely normalized to mint base units.", evidence: { url: explorer(evidence.mintAddress), label: "SPL mint on Devnet" } };
      matches = expected === BigInt(evidence.supplyBaseUnits);
    } else if (category === "mint_authority" || category === "freeze_authority") {
      const authority = category === "mint_authority" ? evidence.mintAuthority : evidence.freezeAuthority;
      observed = authority ?? "None";
      matches = typeof claim.value === "string" && (["none", "revoked", "renounced", "disabled", "null"].includes(claim.value.toLowerCase())) ? authority === null : authority !== null && claim.value === authority;
    } else if (category === "allocation") {
      const key = Object.keys(allocationNames).find((name) => claim.label.toLowerCase().includes(name));
      const bucket = key ? allocationNames[key] : null;
      const amount = bucket ? evidence.startup?.allocationsBaseUnits[bucket] : undefined;
      if (amount !== undefined) {
        const percent = numericClaim(claim, evidence.decimals);
        observed = `${display(amount, evidence.decimals)} tokens (${amount} base units)`;
        if (percent === null) return { ...base, onchainValue: observed, status: "UNVERIFIABLE" as const, explanation: "The allocation unit or precision cannot be normalized safely.", evidence: { url: explorer(evidence.startup!.address), label: "VouchVault startup account on Devnet" } };
        const percentUnit = claim.unit === "%" || (claim.unit ?? "").toLowerCase().includes("percent");
        matches = percentUnit ? percent * BigInt(evidence.supplyBaseUnits) === BigInt(amount) * 10000n : percent === BigInt(amount);
      }
    } else {
      return { ...base, onchainValue: null, status: "UNVERIFIABLE" as const, explanation: "The supplied on-chain evidence does not establish this vesting commitment.", evidence: null };
    }
    if (observed === null) return { ...base, onchainValue: null, status: "UNVERIFIABLE" as const, explanation: "Required on-chain account evidence is unavailable for this comparison.", evidence: null };
    const address = category === "allocation" ? evidence.startup?.address ?? evidence.mintAddress : evidence.mintAddress;
    return { ...base, onchainValue: observed, status: matches ? "MATCH" as const : "DISCREPANCY" as const, explanation: matches ? "The observed on-chain value agrees with the extracted commitment." : "The observed on-chain value differs from the extracted commitment or its units could not be matched exactly.", evidence: { url: explorer(address), label: `${category === "allocation" ? "VouchVault startup account" : "SPL mint"} on Devnet` } };
    });
  });
}
