import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync, realpathSync, statSync } from "node:fs";
import { relative, sep } from "node:path";
import {
  Connection,
  Keypair,
  LAMPORTS_PER_SOL,
  PublicKey,
} from "@solana/web3.js";
import {
  getMinimumBalanceForRentExemptAccount,
  getMinimumBalanceForRentExemptMint,
  TOKEN_PROGRAM_ID,
} from "@solana/spl-token";

const ROOT = realpathSync(new URL("..", import.meta.url).pathname);
const RPC = "https://api.devnet.solana.com";
const GENESIS = "EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG";
const LIMIT = 2.5 * LAMPORTS_PER_SOL;
const GROWTH_ID = "CBaXRnfCpbwwoUb6dKdvkM4BdCcr2tkFGzo3aMjmQCZU";
const SOURCE_ID = "6QZmvsvqYLNqVmyck1YNPxpboVPAocEh2JR3zkzbA6v2";
const PAYER_ID = "8oh1TN7e11WK9ipGiSmp84hy6Nh9uPv9hFN9P6C7H3dB";
const PREFUNDING = process.env.VOUCHVAULT_PREFUNDING_PREFLIGHT === "YES";

function loadKeypair(path, name) {
  if (!path)
    throw new Error(`${name} must be set to an external keypair path.`);
  const absolute = realpathSync(path);
  const rel = relative(ROOT, absolute);
  if (
    rel === "" ||
    (!rel.startsWith(`..${sep}`) && rel !== ".." && !rel.startsWith(sep))
  ) {
    throw new Error(`${name} must be stored outside the repository.`);
  }
  if ((statSync(absolute).mode & 0o077) !== 0) {
    throw new Error(`${name} file permissions must be 0600 or stricter.`);
  }
  const bytes = JSON.parse(readFileSync(absolute, "utf8"));
  return Keypair.fromSecretKey(Uint8Array.from(bytes));
}

const source = readFileSync(
  `${ROOT}/programs/vouchvault-growth/src/lib.rs`,
  "utf8",
);
const declaredId = source.match(/declare_id!\("([^"]+)"\)/)?.[1];
assert.equal(
  declaredId,
  GROWTH_ID,
  "Growth program source ID differs from the preflight pin.",
);
const idl = JSON.parse(
  readFileSync(`${ROOT}/target/idl/vouchvault_growth.json`, "utf8"),
);
assert.equal(
  idl.address,
  GROWTH_ID,
  "Growth IDL address does not match source.",
);
const artifact = readFileSync(`${ROOT}/target/deploy/vouchvault_growth.so`);
assert.equal(
  artifact.subarray(0, 4).toString("hex"),
  "7f454c46",
  "Growth artifact is not an SBF ELF binary.",
);
const programKey = loadKeypair(
  process.env.VOUCHVAULT_GROWTH_PROGRAM_KEYPAIR ??
    "/home/farmers-boy/.config/solana/vouchvault-growth-program.json",
  "VOUCHVAULT_GROWTH_PROGRAM_KEYPAIR",
);
assert.equal(
  programKey.publicKey.toBase58(),
  GROWTH_ID,
  "Growth program keypair does not match the program ID.",
);
const payer = loadKeypair(process.env.ANCHOR_WALLET, "ANCHOR_WALLET");
const approvedSource = loadKeypair(
  "/home/farmers-boy/.config/solana/vouchvault-devnet-deployer.json",
  "approved VouchVault Devnet source",
);
const mint = loadKeypair(process.env.VUSDC_MINT_KEYPAIR, "VUSDC_MINT_KEYPAIR");
const mintAuthority = loadKeypair(
  process.env.VUSDC_AUTHORITY_KEYPAIR,
  "VUSDC_AUTHORITY_KEYPAIR",
);
assert.notEqual(payer.publicKey.toBase58(), programKey.publicKey.toBase58());
assert.equal(approvedSource.publicKey.toBase58(), SOURCE_ID, "Approved source keypair address mismatch.");
assert.equal(payer.publicKey.toBase58(), PAYER_ID, "Growth payer keypair address mismatch.");
assert.notEqual(
  mintAuthority.publicKey.toBase58(),
  programKey.publicKey.toBase58(),
);

const connection = new Connection(RPC, "confirmed");
assert.equal(
  await connection.getGenesisHash(),
  GENESIS,
  "RPC is not Solana Devnet.",
);
const [programRent, mintRent, ataRent, profileRent, campaignRent, configRent, payerLamports, sourceLamports, destinationInfo] = await Promise.all([
  connection.getMinimumBalanceForRentExemption(artifact.length),
  getMinimumBalanceForRentExemptMint(connection),
  getMinimumBalanceForRentExemptAccount(connection),
  connection.getMinimumBalanceForRentExemption(8 + 65),
  connection.getMinimumBalanceForRentExemption(452),
  connection.getMinimumBalanceForRentExemption(8 + 32 * 4 + 3),
  connection.getBalance(payer.publicKey, "confirmed"),
  connection.getBalance(approvedSource.publicKey, "confirmed"),
  connection.getAccountInfo(payer.publicKey, "confirmed"),
]);
const conservativeFees = 50_000_000;
const demoWalletFunding = 50_000_000;
const ataCount = 4; // mint treasury, startup, creator and campaign vault
const estimatedTotal = programRent + mintRent + ataRent * ataCount + profileRent * 2 + campaignRent + configRent + conservativeFees + demoWalletFunding;
const sha256 = createHash("sha256").update(artifact).digest("hex");

console.log(
  "VouchVault Growth Devnet preflight — read-only; no transaction will be sent.",
);
console.log(`Cluster: Devnet (${GENESIS})`);
console.log(`Growth program ID: ${GROWTH_ID}`);
console.log(`Growth artifact: ${artifact.length} bytes · SHA-256 ${sha256}`);
console.log(
  `vUSDC mint address (offline keypair): ${mint.publicKey.toBase58()}`,
);
console.log(`SPL Token Program: ${TOKEN_PROGRAM_ID.toBase58()}`);
console.log(
  `Dedicated payer: ${payer.publicKey.toBase58()} · balance ${(payerLamports / LAMPORTS_PER_SOL).toFixed(9)} SOL`,
);
console.log(`Approved source: ${approvedSource.publicKey.toBase58()} · balance ${(sourceLamports / LAMPORTS_PER_SOL).toFixed(9)} SOL`);
console.log(
  `Program rent: ${(programRent / LAMPORTS_PER_SOL).toFixed(9)} SOL`,
);
console.log(
  `Planned rent: mint ${(mintRent / LAMPORTS_PER_SOL).toFixed(9)}, ${ataCount} token accounts ${(ataRent * ataCount / LAMPORTS_PER_SOL).toFixed(9)}, profiles ${(profileRent * 2 / LAMPORTS_PER_SOL).toFixed(9)}, campaign ${(campaignRent / LAMPORTS_PER_SOL).toFixed(9)}, GlobalConfig ${(configRent / LAMPORTS_PER_SOL).toFixed(9)} SOL`,
);
console.log(
  `Conservative fees + demo creator wallet SOL: ${((conservativeFees + demoWalletFunding) / LAMPORTS_PER_SOL).toFixed(9)} SOL`,
);
console.log(
  `Aggregate estimated expenditure: ${(estimatedTotal / LAMPORTS_PER_SOL).toFixed(9)} SOL`,
);
console.log(
  `Authorized total limit: ${(LIMIT / LAMPORTS_PER_SOL).toFixed(3)} SOL`,
);
if (destinationInfo && payerLamports === 0) {
  console.error("BLOCKED: Growth payer has an account with zero balance; expected a nonexistent or funded destination account.");
  process.exitCode = 1;
} else if (estimatedTotal > LIMIT) {
  console.error(
    `BLOCKED: the estimated minimum exceeds the authorized limit by ${((estimatedTotal - LIMIT) / LAMPORTS_PER_SOL).toFixed(9)} SOL. No transaction was sent.`,
  );
  process.exitCode = 1;
} else if (PREFUNDING && payerLamports === 0 && sourceLamports >= 7_500_005_000) {
  console.log("Pre-funding identity, cluster, source reserve, destination, artifact and full demo cost checks passed. The approved 2.5 SOL transfer would cover the estimate; no transaction was sent.");
} else if (PREFUNDING) {
  console.error("BLOCKED: pre-funding balance conditions failed (Growth payer must be zero and source must retain at least 5 SOL plus the transfer and fee). No transaction was sent.");
  process.exitCode = 1;
} else if (payerLamports < estimatedTotal) {
  console.error(
    `BLOCKED: payer balance is short by ${((estimatedTotal - payerLamports) / LAMPORTS_PER_SOL).toFixed(9)} SOL. No top-up or transaction was attempted.`,
  );
  process.exitCode = 1;
} else {
  console.log(
    "Preflight cost gate passed; deployment still requires a separate deployment command and independent post-deploy verification.",
  );
}
