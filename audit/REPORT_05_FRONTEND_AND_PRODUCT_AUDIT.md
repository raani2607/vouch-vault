# Frontend and Product Audit

## Architecture / wallet / RPC

Next.js client app (`app/page.tsx`) selects among Overview, Create, Vesting, Simulator; `providers.tsx` configures Phantom and Solflare wallet adapters. `lib/chain.ts` wraps Anchor JS and web3; transaction path builds a legacy `Transaction`, obtains a confirmed blockhash, asks wallet to sign, sends with preflight enabled, confirms confirmed then finalized (`232-295`). RPC URL and program ID come from `lib/config.ts` and shared chain config, default cluster is devnet. Genesis hash is checked before mutation (`config.ts:26-72`). No backend, relay, external indexer, or push subscriptions; state refresh polls on a timer and direct account reads. Cluster selection is environment-based.

## User journeys

- **Discover/inspect:** `listPublicStartups()` retrieves every StartupConfig with Anchor `all()` and hydrates its ledger, mint and vault balances (`chain.ts:297-354`). Lookup accepts Startup PDA or mint (`356-379`). Public names are not on-chain; name helper stores them in localStorage, so other viewers see identity/address rather than canonical startup name.
- **Create:** wizard validates name, decimals, supply and exact four-way allocation; IDs are deterministic hash strings. `createStartup()` submits initialization, each missing vault independently, funding, then finalization; recovery reloads state (`chain.ts:494-778`). These are not a single atomic transaction; wallet prompt/fees and partial progress repeat.
- **Resume:** requires original founder wallet; state-based missing-step recovery (`781-824`). Good resilience against interrupted process.
- **Vesting:** UI supports creation, activation, viewing, and claims; chain verifies claims. Escrow is funded on creation, even before founder activation.
- **Treasury:** all local bigint math, no RPC state, wallet transaction, swap, or fee flow (`TreasurySimulator.tsx:14-32`). Labeled simulator, which is appropriate.

## Findings and usability

1. **Lifecycle claim exceeds UX behavior (HIGH product):** README calls it atomic; UI actually asks for serial signatures across as many as seven transactions. It does have lifecycle recovery. Update description and show per-step signatures/fees, or combine steps only if transaction size/runtime permits.
2. **Discovery depends on full RPC scans:** direct account enumeration is easy to independently verify, but may hit provider response/compute limits at scale; hydration makes additional requests per startup. Add pagination/indexer only when necessary and always reconcile against chain.
3. **Display identity is local:** labels saved by one browser are not shared/verifiable. Product should either publish metadata pointer/hash through a specified mechanism or clearly show raw on-chain ID as source of truth.
4. **Three unusable balances:** overview can show all four allocations, but only locked reserve supports program spending. Do not imply operational treasury or incentive distribution.
5. **Local browser history is non-authoritative:** history module explicitly merges localStorage and RPC; clear provenance labels help. Local records can be altered/removed by user and do not prove state.
6. **Failure UX:** transaction helper preserves submitted signatures and reports confirmation timeouts to prevent blind retry; page has error banner. Refresh failures are generally caught by UI state. Activity fetch only returns last 10 signatures per target; history may be incomplete.
7. **No account subscription:** polling refresh (page.tsx around 273-303) creates delay and RPC load; okay for prototype.

## Completeness

This is a working protocol client prototype with on-chain creation and vesting flows, not a complete end-to-end token economy. It lacks usable allocation spending, treasury fee execution, market launch/liquidity creation, canonical metadata, and deployed reference project. The simulator is clearly local, not fake on-chain data. The README appropriately marks deployment placeholders and simulation scope in parts; broad claims such as "zero off-chain custody" describe no server custody, but there is still browser localStorage metadata.

## Recommendations

- Make public verification the core deliverable: show declared allocations, actual balances, mint/freeze authority, schedule escrow/claimed, current network and verification timestamp.
- Add a “what this does not do” disclosure: no swap, launch liquidity, spend controls for three buckets, or public deployment yet.
- Keep account addresses and RPC-derived facts separable from local labels/history.
- For the event demo, provide known project address, reproducible local or Devnet lifecycle transactions, screenshots/short capture and exact verification steps.
- Avoid adding AI scoring or complex swap paths before deployment and core lifecycle proof.
