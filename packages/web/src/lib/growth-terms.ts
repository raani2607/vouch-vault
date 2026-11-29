export const GROWTH_SETTLEMENT_POLICY_VERSION = "settlement-policy-v1";
export const GROWTH_SETTLEMENT_POLICY_HASH =
  "08bd4464126d5b4291482aafe1923dcd9cdebef060e9748ea68981522b1c88a4";

export function campaignTermsPayload(input: {
  resolver: string;
  title: string;
  terms: string;
  budgetBaseUnits: string;
  deadline: string;
  reviewSeconds: string;
}) {
  return [
    "v1",
    GROWTH_SETTLEMENT_POLICY_VERSION,
    `resolver=${input.resolver}`,
    `review-seconds=${input.reviewSeconds}`,
    "dispute-resolver-release-or-refund",
    "resolver-timeout=604800",
    "fallback=50-50-rounded-in-favor-of-startup",
    input.title.trim(),
    input.terms.trim(),
    input.budgetBaseUnits,
    input.deadline,
  ].join("\n");
}
