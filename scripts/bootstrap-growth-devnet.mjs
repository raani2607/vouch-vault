import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync, realpathSync, statSync } from "node:fs";
import { relative, sep } from "node:path";
import {
  AnchorProvider,
  Program,
} from "@anchor-lang/core";
import {
  ASSOCIATED_TOKEN_PROGRAM_ID,
  createAssociatedTokenAccountIdempotentInstruction,
  getAccount,
  getAssociatedTokenAddressSync,
  getMint,
  TOKEN_PROGRAM_ID,
  transfer,
} from "@solana/spl-token";
import {
  Connection,
  Keypair,
  PublicKey,
  SystemProgram,
  Transaction,
  sendAndConfirmTransaction,
  LAMPORTS_PER_SOL,
} from "@solana/web3.js";

const ROOT = realpathSync(new URL("..", import.meta.url).pathname);
const RPC = "https://api.devnet.solana.com";
const GENESIS = "EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG";
const PROGRAM_ID = new PublicKey("CBaXRnfCpbwwoUb6dKdvkM4BdCcr2tkFGzo3aMjmQCZU");
const SUPPLY = 100_000n * 1_000_000n;
const STARTUP_DISTRIBUTION = 50_000n * 1_000_000n;
const WALLET_FUNDING = 50_000_000;
const PAYER_RESERVE = 300_000_000;

function load(name) {
  const candidate = process.env[name];
  if (!candidate) throw new Error(`${name} must be an external keypair path.`);
  const file = realpathSync(candidate);
  const rel = relative(ROOT, file);
  if (rel === "" || (!rel.startsWith(`..${sep}`) && rel !== ".." && !rel.startsWith(sep)))
    throw new Error(`${name} must point outside the repository.`);
  if ((statSync(file).mode & 0o077) !== 0)
    throw new Error(`${name} permissions must be 0600 or stricter.`);
  return Keypair.fromSecretKey(Uint8Array.from(JSON.parse(readFileSync(file, "utf8"))));
}

const payer = load("ANCHOR_WALLET");
const resolver = load("VOUCHVAULT_GROWTH_RESOLVER_KEYPAIR");
const startup = load("VOUCHVAULT_GROWTH_TEST_STARTUP_KEYPAIR");
const creator = load("VOUCHVAULT_GROWTH_TEST_CREATOR_KEYPAIR");
const mint = load("VUSDC_MINT_KEYPAIR");
const mintAuthority = load("VUSDC_AUTHORITY_KEYPAIR");
assert.equal(new Set([payer, resolver, startup, creator, mintAuthority].map((key) => key.publicKey.toBase58())).size, 5,
  "admin, resolver, demo participants and mint authority must be separate keys");

const connection = new Connection(RPC, "confirmed");
assert.equal(await connection.getGenesisHash(), GENESIS, "RPC must be Devnet");
const programInfo = await connection.getAccountInfo(PROGRAM_ID, "confirmed");
assert(programInfo?.executable, "Growth program is not deployed and executable");
const mintInfo = await getMint(connection, mint.publicKey, "confirmed", TOKEN_PROGRAM_ID);
assert.equal(mintInfo.decimals, 6);
assert.equal(mintInfo.supply, SUPPLY);
assert.equal(mintInfo.mintAuthority, null, "minting authority must be revoked after the fixed issuance");
assert.equal(mintInfo.freezeAuthority, null);

const configAddress = PublicKey.findProgramAddressSync([Buffer.from("global")], PROGRAM_ID)[0];
const startupProfile = PublicKey.findProgramAddressSync([Buffer.from("startup"), startup.publicKey.toBuffer()], PROGRAM_ID)[0];
const creatorProfile = PublicKey.findProgramAddressSync([Buffer.from("creator"), creator.publicKey.toBuffer()], PROGRAM_ID)[0];
const startupAta = getAssociatedTokenAddressSync(mint.publicKey, startup.publicKey);
const creatorAta = getAssociatedTokenAddressSync(mint.publicKey, creator.publicKey);
const treasuryAta = getAssociatedTokenAddressSync(mint.publicKey, mintAuthority.publicKey);
const [configInfo, startupProfileInfo, creatorProfileInfo, startupAtaInfo, creatorAtaInfo, treasury] = await Promise.all([
  connection.getAccountInfo(configAddress, "confirmed"),
  connection.getAccountInfo(startupProfile, "confirmed"),
  connection.getAccountInfo(creatorProfile, "confirmed"),
  connection.getAccountInfo(startupAta, "confirmed"),
  connection.getAccountInfo(creatorAta, "confirmed"),
  getAccount(connection, treasuryAta, "confirmed", TOKEN_PROGRAM_ID),
]);
const [existingStartupTokens, existingCreatorTokens] = await Promise.all([
  startupAtaInfo ? getAccount(connection, startupAta, "confirmed", TOKEN_PROGRAM_ID) : Promise.resolve({ amount: 0n }),
  creatorAtaInfo ? getAccount(connection, creatorAta, "confirmed", TOKEN_PROGRAM_ID) : Promise.resolve({ amount: 0n }),
]);
assert.equal(treasury.amount + existingStartupTokens.amount + existingCreatorTokens.amount, SUPPLY,
  "treasury and demo wallets must account for the entire fixed issuance");

const [configRent, profileRent, ataRent, payerBalance, startupBalance, creatorBalance] = await Promise.all([
  connection.getMinimumBalanceForRentExemption(139),
  connection.getMinimumBalanceForRentExemption(73),
  connection.getMinimumBalanceForRentExemption(165),
  connection.getBalance(payer.publicKey, "confirmed"),
  connection.getBalance(startup.publicKey, "confirmed"),
  connection.getBalance(creator.publicKey, "confirmed"),
]);
const estimate = (configInfo ? 0 : configRent) + (startupProfileInfo ? 0 : profileRent) +
  (creatorProfileInfo ? 0 : profileRent) + (startupAtaInfo ? 0 : ataRent) +
  (creatorAtaInfo ? 0 : ataRent) + Math.max(0, WALLET_FUNDING + (startupProfileInfo ? 0 : profileRent) - startupBalance) +
  Math.max(0, WALLET_FUNDING + (creatorProfileInfo ? 0 : profileRent) - creatorBalance) + 25_000_000;
assert(payerBalance >= estimate + PAYER_RESERVE,
  "Bootstrap would use the reserved operating margin; no transaction was sent");

const wallet = {
  publicKey: payer.publicKey,
  async signTransaction(transaction) { transaction.partialSign(payer); return transaction; },
  async signAllTransactions(transactions) { for (const transaction of transactions) transaction.partialSign(payer); return transactions; },
};
const provider = new AnchorProvider(connection, wallet, { commitment: "confirmed", preflightCommitment: "confirmed" });
const idl = JSON.parse(readFileSync(`${ROOT}/target/idl/vouchvault_growth.json`, "utf8"));
assert.equal(idl.address, PROGRAM_ID.toBase58());
const program = new Program(idl, provider);
const signatures = [];
const digest = (label) => [...createHash("sha256").update(label).digest()];

if (configInfo) {
  const config = await program.account.globalConfig.fetch(configAddress);
  assert.equal(config.admin.toBase58(), payer.publicKey.toBase58());
  assert.equal(config.resolver.toBase58(), resolver.publicKey.toBase58());
  assert.equal(config.mint.toBase58(), mint.publicKey.toBase58());
  assert.equal(config.tokenProgram.toBase58(), TOKEN_PROGRAM_ID.toBase58());
} else {
  signatures.push(await program.methods.initializeConfig(resolver.publicKey)
    .accountsStrict({ admin: payer.publicKey, config: configAddress, mint: mint.publicKey,
      tokenProgram: TOKEN_PROGRAM_ID, systemProgram: SystemProgram.programId })
    .rpc());
}

for (const [keypair, role, address, existing] of [
  [startup, "startup", startupProfile, startupProfileInfo],
  [creator, "creator", creatorProfile, creatorProfileInfo],
]) {
  const currentBalance = await connection.getBalance(keypair.publicKey, "confirmed");
  const targetBalance = WALLET_FUNDING + (existing ? 0 : profileRent);
  if (currentBalance < targetBalance) {
    const tx = new Transaction().add(SystemProgram.transfer({
      fromPubkey: payer.publicKey, toPubkey: keypair.publicKey,
      lamports: targetBalance - currentBalance,
    }));
    signatures.push(await sendAndConfirmTransaction(connection, tx, [payer], { commitment: "confirmed" }));
  }
  if (existing) {
    const profile = await program.account[`${role}Profile`].fetch(address);
    assert.equal(profile.authority.toBase58(), keypair.publicKey.toBase58());
  } else {
    signatures.push(await program.methods[`create${role[0].toUpperCase()}${role.slice(1)}Profile`](digest(`${role}:${keypair.publicKey.toBase58()}`))
      .accountsStrict({ authority: keypair.publicKey, profile: address, systemProgram: SystemProgram.programId })
      .signers([keypair]).rpc());
  }
}

const ataInstructions = [];
if (!startupAtaInfo) ataInstructions.push(createAssociatedTokenAccountIdempotentInstruction(
  payer.publicKey, startupAta, startup.publicKey, mint.publicKey, TOKEN_PROGRAM_ID, ASSOCIATED_TOKEN_PROGRAM_ID));
if (!creatorAtaInfo) ataInstructions.push(createAssociatedTokenAccountIdempotentInstruction(
  payer.publicKey, creatorAta, creator.publicKey, mint.publicKey, TOKEN_PROGRAM_ID, ASSOCIATED_TOKEN_PROGRAM_ID));
if (ataInstructions.length) {
  const tx = new Transaction().add(...ataInstructions);
  signatures.push(await sendAndConfirmTransaction(connection, tx, [payer], { commitment: "confirmed" }));
}
const startupTokenBalance = (await getAccount(connection, startupAta, "confirmed", TOKEN_PROGRAM_ID)).amount;
if (startupTokenBalance < STARTUP_DISTRIBUTION) {
  signatures.push(await transfer(connection, payer, treasuryAta, startupAta, mintAuthority,
    STARTUP_DISTRIBUTION - startupTokenBalance, [], { commitment: "confirmed" }, TOKEN_PROGRAM_ID));
}
const [finalPayerBalance, finalStartupTokens, finalCreatorTokens, finalTreasury] = await Promise.all([
  connection.getBalance(payer.publicKey, "finalized"),
  getAccount(connection, startupAta, "finalized", TOKEN_PROGRAM_ID),
  getAccount(connection, creatorAta, "finalized", TOKEN_PROGRAM_ID),
  getAccount(connection, treasuryAta, "finalized", TOKEN_PROGRAM_ID),
]);
const config = await program.account.globalConfig.fetch(configAddress, "finalized");
assert.equal(config.admin.toBase58(), payer.publicKey.toBase58());
assert.equal(config.resolver.toBase58(), resolver.publicKey.toBase58());
assert(finalStartupTokens.amount >= STARTUP_DISTRIBUTION);
assert.equal(finalStartupTokens.amount + finalCreatorTokens.amount + finalTreasury.amount, SUPPLY);
console.log(`Devnet genesis: ${GENESIS}`);
console.log(`Growth program: ${PROGRAM_ID.toBase58()}`);
console.log(`GlobalConfig PDA: ${configAddress.toBase58()}`);
console.log(`Admin: ${config.admin.toBase58()} · resolver: ${config.resolver.toBase58()} · mint: ${config.mint.toBase58()}`);
console.log(`Startup test wallet/profile: ${startup.publicKey.toBase58()} · ${startupProfile.toBase58()} · SOL ${((await connection.getBalance(startup.publicKey, "finalized")) / LAMPORTS_PER_SOL).toFixed(6)} · vUSDC ${(Number(finalStartupTokens.amount) / 1e6).toFixed(6)}`);
console.log(`Creator test wallet/profile: ${creator.publicKey.toBase58()} · ${creatorProfile.toBase58()} · SOL ${((await connection.getBalance(creator.publicKey, "finalized")) / LAMPORTS_PER_SOL).toFixed(6)} · vUSDC ${(Number(finalCreatorTokens.amount) / 1e6).toFixed(6)}`);
console.log(`Growth payer remaining: ${(finalPayerBalance / LAMPORTS_PER_SOL).toFixed(9)} SOL`);
for (const signature of signatures) console.log(`Transaction: ${signature}`);
