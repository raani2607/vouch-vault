# Reference Demonstration Plan

## Product limitations to disclose

- Market, startup, and community vaults currently have no spending or distribution instructions. They are custody accounts, not operational treasuries. Do not present them as usable treasuries.
- A demonstration may set those three allocations to zero and place the full supply in the locked reserve. All four vault accounts are still created.
- Startup initialization/finalization is resumable but consists of seven sequential founder-signed transactions: initialize startup and mint; create four allocation vaults; fund allocations; finalize and revoke mint authority. It is not atomic.
- Vesting schedule creation and activation are separate founder-signed transactions.
- Claiming is a separate beneficiary-signed transaction. The beneficiary also needs SOL for fees and, if needed, their token account creation.

## Suggested reference configuration

Use an explicitly labeled demonstration startup and a fresh unique 32-byte startup identity. Set total supply to `1,000,000` base units at 6 decimals (1 displayed token), with allocations:

| Bucket | Base units | Display amount |
|---|---:|---:|
| Market inventory | 0 | 0 |
| Startup reserve | 0 | 0 |
| Community reserve | 0 | 0 |
| Locked reserve | 1,000,000 | 1 |
| **Total** | **1,000,000** | **1** |

After finalization, create one schedule for `600,000` base units (0.6 token) for a beneficiary-controlled wallet. Use chain time for schedule parameters: start at current chain time minus 300 seconds, cliff at current chain time minus 120 seconds, and end at current chain time plus 600 seconds. Activate it, then have the beneficiary claim after checking the chain clock and available vested amount. This short schedule permits a positive partial claim during a live demo; if timing slips, wait for more vesting and retry the beneficiary's claim. Remaining locked reserve stays in the controlled locked vault.

## Signer sequence

1. **Founder:** initialize startup and mint.
2. **Founder:** create market, startup, community, and locked vault accounts (four separate transactions).
3. **Founder:** fund the four vaults.
4. **Founder:** finalize supply and revoke mint authority.
5. **Founder:** create vesting schedule, transferring the scheduled amount to escrow.
6. **Founder:** activate the schedule.
7. **Beneficiary:** claim vested tokens to their token account.

This is a recommendation only. No demonstration transactions were submitted.
