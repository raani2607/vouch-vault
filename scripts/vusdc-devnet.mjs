import assert from "node:assert/strict";
import { readFileSync, realpathSync, statSync } from "node:fs";
import { relative, sep } from "node:path";
import {
  Connection,
  Keypair,
  PublicKey,
  LAMPORTS_PER_SOL,
} from "@solana/web3.js";
import {
  ASSOCIATED_TOKEN_PROGRAM_ID,
  AuthorityType,
  createAssociatedTokenAccountIdempotent,
  createMint,
  getAccount,
  getMint,
  getMinimumBalanceForRentExemptAccount,
  getMinimumBalanceForRentExemptMint,
  getAssociatedTokenAddress,
  mintTo,
  setAuthority,
  TOKEN_PROGRAM_ID,
} from "@solana/spl-token";

const RPC = "https://api.devnet.solana.com";
const GENESIS = "EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG";
const DECIMALS = 6;
const INITIAL_SUPPLY = 100_000n * 10n ** BigInt(DECIMALS);
const MAX_TOTAL_SPEND = 2.5 * LAMPORTS_PER_SOL;
const root = realpathSync(new URL("..", import.meta.url).pathname);

function requireKeypairPath(name) {
  const candidate = process.env[name];
  if (!candidate)
    throw new Error(`${name} must be set to an external keypair file path.`);
  const path = realpathSync(candidate);
  const rel = relative(root, path);
  if (
    rel === "" ||
    (!rel.startsWith(`..${sep}`) && rel !== ".." && !rel.startsWith(sep))
  ) {
    throw new Error(`${name} must point outside the repository.`);
  }
  if ((statSync(path).mode & 0o077) !== 0) {
    throw new Error(`${name} keypair permissions must be 0600 or stricter.`);
  }
  return path;
}

function loadKeypair(name) {
  const path = requireKeypairPath(name);
  const bytes = JSON.parse(readFileSync(path, "utf8"));
  return Keypair.fromSecretKey(Uint8Array.from(bytes));
}

const mode = process.argv[2] ?? "verify";
if (!new Set(["verify", "create"]).has(mode)) {
  throw new Error("Usage: node scripts/vusdc-devnet.mjs [verify|create]");
}

const connection = new Connection(RPC, "confirmed");
assert.equal(
  await connection.getGenesisHash(),
  GENESIS,
  "RPC is not Solana Devnet.",
);
const mintKeypair = loadKeypair("VUSDC_MINT_KEYPAIR");
const mintAddress = mintKeypair.publicKey;
const mintAuthority = loadKeypair("VUSDC_AUTHORITY_KEYPAIR");
const payer = loadKeypair("ANCHOR_WALLET");
let mintInfo = await connection.getAccountInfo(mintAddress, "confirmed");

if (!mintInfo && mode === "verify") {
  throw new Error(
    `vUSDC mint ${mintAddress.toBase58()} does not exist on Devnet.`,
  );
}

const ata = await getAssociatedTokenAddress(
  mintAddress,
  mintAuthority.publicKey,
);
const estimatedMintRent = await getMinimumBalanceForRentExemptMint(connection);
const estimatedAtaRent =
  await getMinimumBalanceForRentExemptAccount(connection);
const ataInfo = await connection.getAccountInfo(ata, "confirmed");
const payerBalance = await connection.getBalance(payer.publicKey, "confirmed");
const displayedBalance = (payerBalance / LAMPORTS_PER_SOL).toFixed(9);

if (mode === "create") {
  const expectedMinimum =
    (mintInfo ? 0 : estimatedMintRent) +
    (ataInfo ? 0 : estimatedAtaRent) +
    5_000_000;
  if (expectedMinimum > MAX_TOTAL_SPEND)
    throw new Error("Estimated costs exceed the authorized 2.5 SOL ceiling.");
  if (payerBalance < expectedMinimum) {
    throw new Error(
      `Insufficient Devnet SOL: payer has ${displayedBalance} SOL; at least ${(expectedMinimum / LAMPORTS_PER_SOL).toFixed(9)} SOL is required for this operation. No transaction was sent.`,
    );
  }
  if (!mintInfo) {
    await createMint(
      connection,
      payer,
      mintAuthority.publicKey,
      null,
      DECIMALS,
      mintKeypair,
      { commitment: "confirmed" },
      TOKEN_PROGRAM_ID,
    );
    mintInfo = await connection.getAccountInfo(mintAddress, "confirmed");
    if (!mintInfo)
      throw new Error(
        "Mint creation was not independently visible after confirmation.",
      );
  }
}

const mint = await getMint(
  connection,
  mintAddress,
  "confirmed",
  TOKEN_PROGRAM_ID,
);
assert.equal(mint.decimals, DECIMALS, "vUSDC mint must use six decimals.");
if (mint.mintAuthority) {
  assert.equal(
    mint.mintAuthority.toBase58(),
    mintAuthority.publicKey.toBase58(),
    "Mint authority does not match the dedicated test-token authority.",
  );
} else {
  assert.equal(
    mint.supply,
    INITIAL_SUPPLY,
    "Mint authority may be absent only after the full fixed issuance.",
  );
}
assert.equal(
  mint.freezeAuthority,
  null,
  "vUSDC freeze authority must be absent.",
);
assert.equal(
  mint.supply <= INITIAL_SUPPLY,
  true,
  "Mint supply exceeds the fixed initial supply cap.",
);

if (mode === "create" && !ataInfo) {
  await createAssociatedTokenAccountIdempotent(
    connection,
    payer,
    mintAddress,
    mintAuthority.publicKey,
    { commitment: "confirmed" },
    TOKEN_PROGRAM_ID,
    ASSOCIATED_TOKEN_PROGRAM_ID,
  );
}

if (mode === "create" && mint.supply === 0n) {
  await mintTo(
    connection,
    payer,
    mintAddress,
    ata,
    mintAuthority,
    INITIAL_SUPPLY,
    [],
    { commitment: "confirmed" },
    TOKEN_PROGRAM_ID,
  );
}

let finalMint = await getMint(
  connection,
  mintAddress,
  "confirmed",
  TOKEN_PROGRAM_ID,
);
if (
  mode === "create" &&
  finalMint.supply !== 0n &&
  finalMint.supply !== INITIAL_SUPPLY
) {
  throw new Error(
    "Existing supply is neither zero nor the documented full issuance; refusing to mint or alter it.",
  );
}
if (mode === "create" && finalMint.mintAuthority) {
  const revokeSignature = await setAuthority(
    connection,
    payer,
    mintAddress,
    mintAuthority,
    AuthorityType.MintTokens,
    null,
    [],
    { commitment: "confirmed" },
    TOKEN_PROGRAM_ID,
  );
  console.log(`Mint authority revocation signature: ${revokeSignature}`);
  finalMint = await getMint(connection, mintAddress, "finalized", TOKEN_PROGRAM_ID);
}
if (mode === "verify") {
  assert.equal(
    finalMint.mintAuthority,
    null,
    "vUSDC mint authority must be revoked after the fixed issuance.",
  );
  assert.equal(finalMint.supply, INITIAL_SUPPLY, "vUSDC must have the documented fixed issuance.");
}
const treasury = await getAccount(
  connection,
  ata,
  "confirmed",
  TOKEN_PROGRAM_ID,
).catch(() => null);
console.log(`Cluster: Devnet (${GENESIS})`);
console.log(`Mode: ${mode}`);
console.log(`vUSDC mint: ${mintAddress.toBase58()}`);
console.log(`Token program: ${TOKEN_PROGRAM_ID.toBase58()}`);
console.log(`Decimals: ${finalMint.decimals}`);
console.log(
  `Supply: ${finalMint.supply.toString()} base units (${(Number(finalMint.supply) / 10 ** DECIMALS).toFixed(6)} vUSDC)`,
);
console.log(
  `Dedicated mint authority: ${finalMint.mintAuthority?.toBase58() ?? "none"}`,
);
console.log(
  `Freeze authority: ${finalMint.freezeAuthority?.toBase58() ?? "none"}`,
);
console.log(`Test treasury ATA: ${ata.toBase58()}`);
console.log(
  `Treasury balance: ${treasury?.amount.toString() ?? "0"} base units`,
);
console.log(`Payer balance before operation: ${displayedBalance} SOL`);
