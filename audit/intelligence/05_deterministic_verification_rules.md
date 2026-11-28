# Deterministic verification rules

Implemented statuses: MATCH, DISCREPANCY, UNVERIFIABLE and NOT_DISCLOSED. The verifier normalizes token amounts to base units at the observed mint decimals and supports exact percentage-to-allocation comparisons. It marks claims with low confidence, ambiguity, conflicting extracted values, or insufficient evidence UNVERIFIABLE. It only compares allocations to explicitly named protocol buckets; it does not equate team/founder/investor allocations with the startup reserve. Vesting commitments remain UNVERIFIABLE.

The Groq model does not assign or override statuses. Its output is explanatory only. Every finding includes source context, explanation, evidence link where applicable and observation timestamp.

Unit coverage includes matching and discrepant supply, precision uncertainty, missing claims, contradictory claims, concept mismatch, and injected source text. See `packages/web/src/lib/auditor/auditor.test.ts`.
