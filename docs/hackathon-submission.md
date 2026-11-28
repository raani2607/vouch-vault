# Hackathon submission description

**VouchVault — Create transparent tokenomics. Prove them on-chain.**

VouchVault uses Solana programs to enforce a fixed token supply, partition allocations into deterministic vaults, cap founder distributions, revoke mint authority at finalization, and back beneficiary vesting with escrow. Anyone can inspect the Devnet state and transaction evidence.

The optional AI Auditor brings public promises into that evidence flow: Firecrawl extracts sourced tokenomics statements, Devnet RPC supplies current account facts, deterministic code assigns MATCH, DISCREPANCY, UNVERIFIABLE, or NOT_DISCLOSED, and Groq explains the findings with traceable links. Solana establishes the facts. AI investigates and explains them.

The live implementation is a Devnet prototype. Firecrawl/Groq require server keys; Supabase persistence is not configured. The app does not label a project safe or trustworthy, and it does not execute trades, transfers, or autonomous financial actions.
