import { readFileSync } from "node:fs";
import { randomBytes } from "node:crypto";
import { AnchorProvider, BN, Program } from "@anchor-lang/core";
import {
  createAssociatedTokenAccountIdempotentInstruction,
  getAssociatedTokenAddress,
  getAccount,
  getMint,
  TOKEN_PROGRAM_ID,
} from "@solana/spl-token";
import {
  Connection,
  Keypair,
  LAMPORTS_PER_SOL,
  PublicKey,
  SystemProgram,
  SYSVAR_CLOCK_PUBKEY,
  SYSVAR_RENT_PUBKEY,
  Transaction,
} from "@solana/web3.js";

const RPC = "https://api.devnet.solana.com";
const GENESIS = "EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG";
const PROGRAM_ID = new PublicKey(
  "3RV7NRVSTabzrkuKywR3YNXazG8JSJcDo1v6BbD9Nwet",
);
const INITIAL_BALANCE = 10 * LAMPORTS_PER_SOL;
const SPEND_CAP = 3 * LAMPORTS_PER_SOL;
const DEPLOYER_PATH = process.env.ANCHOR_WALLET;
const BENEFICIARY_PATH = process.env.VOUCHVAULT_DEMO_BENEFICIARY;
if (!DEPLOYER_PATH || !BENEFICIARY_PATH)
  throw new Error(
    "Set ANCHOR_WALLET and VOUCHVAULT_DEMO_BENEFICIARY to external keypair file paths.",
  );

const secret = (path) =>
  Uint8Array.from(JSON.parse(readFileSync(path, "utf8")));
const founder = Keypair.fromSecretKey(secret(DEPLOYER_PATH));
const beneficiary = Keypair.fromSecretKey(secret(BENEFICIARY_PATH));
const connection = new Connection(RPC, "confirmed");
const genesis = await connection.getGenesisHash();
if (genesis !== GENESIS) throw new Error(`Wrong cluster genesis: ${genesis}`);
const startingBalance = await connection.getBalance(
  founder.publicKey,
  "confirmed",
);
if (startingBalance > INITIAL_BALANCE)
  throw new Error(
    "Starting balance exceeds the tracked verified 10 SOL balance; refresh the spend baseline before continuing.",
  );

const wallet = {
  publicKey: founder.publicKey,
  signTransaction: async (transaction) => {
    transaction.partialSign(founder);
    return transaction;
  },
  signAllTransactions: async (transactions) =>
    transactions.map((transaction) => {
      transaction.partialSign(founder);
      return transaction;
    }),
};
const provider = new AnchorProvider(connection, wallet, {
  commitment: "confirmed",
  preflightCommitment: "confirmed",
});
const idl = JSON.parse(
  readFileSync("target/idl/vouchvault_token.json", "utf8"),
);
const program = new Program(idl, provider);
const pda = (...seeds) =>
  PublicKey.findProgramAddressSync(seeds, PROGRAM_ID)[0];
const startupId = randomBytes(32);
const startup = pda(
  Buffer.from("startup"),
  founder.publicKey.toBuffer(),
  startupId,
);
const ledger = pda(
  Buffer.from("allocation"),
  founder.publicKey.toBuffer(),
  startupId,
);
const mintAuthority = pda(
  Buffer.from("mint-authority"),
  founder.publicKey.toBuffer(),
  startupId,
);
const mint = pda(Buffer.from("mint"), founder.publicKey.toBuffer(), startupId);
const vaults = [0, 1, 2, 3].map((i) =>
  pda(Buffer.from("vault"), startup.toBuffer(), Buffer.from([i])),
);
const beneficiaryAta = await getAssociatedTokenAddress(
  mint,
  beneficiary.publicKey,
);
const records = {};
const ensureSpend = async (reserveLamports = 0.12 * LAMPORTS_PER_SOL) => {
  const balance = await connection.getBalance(founder.publicKey, "confirmed");
  if (INITIAL_BALANCE - balance + reserveLamports > SPEND_CAP)
    throw new Error(
      "Projected Devnet spend would exceed the authorized 3 SOL cap; stopping.",
    );
};
const run = async (name, method) => {
  await ensureSpend();
  const signature = await method();
  const confirmation = await connection.confirmTransaction(
    signature,
    "confirmed",
  );
  if (confirmation.value.err)
    throw new Error(
      `${name} failed: ${JSON.stringify(confirmation.value.err)}`,
    );
  records[name] = signature;
  process.stdout.write(`${name}: ${signature}\n`);
  return signature;
};
const amount = (value) => new BN(value);
const acct = (vault) => vault;

// Give the project-controlled beneficiary wallet only enough SOL for claim fees.
await ensureSpend(0.02 * LAMPORTS_PER_SOL);
await run("beneficiary-funding", () =>
  connection.sendTransaction(
    new Transaction().add(
      SystemProgram.transfer({
        fromPubkey: founder.publicKey,
        toPubkey: beneficiary.publicKey,
        lamports: 10_000_000,
      }),
    ),
    [founder],
  ),
);

await run("startup-initialization", () =>
  program.methods
    .initializeStartup(Array.from(startupId), amount(1_000_000), 6, {
      marketInventory: amount(100_000),
      startupReserve: amount(100_000),
      communityReserve: amount(100_000),
      lockedReserve: amount(700_000),
    })
    .accountsStrict({
      startupAuthority: founder.publicKey,
      startupConfig: startup,
      allocationLedger: ledger,
      mintAuthority,
      mint,
      tokenProgram: TOKEN_PROGRAM_ID,
      systemProgram: SystemProgram.programId,
      rent: SYSVAR_RENT_PUBKEY,
    })
    .rpc(),
);
for (const [i, variant] of [
  "marketInventory",
  "startupReserve",
  "communityReserve",
  "lockedReserve",
].entries()) {
  await run(`vault-${variant}`, () =>
    program.methods
      .createAllocationVault({ [variant]: {} })
      .accountsStrict({
        startupAuthority: founder.publicKey,
        startupConfig: startup,
        allocationLedger: ledger,
        vaultAuthority: mintAuthority,
        mint,
        vault: acct(vaults[i]),
        tokenProgram: TOKEN_PROGRAM_ID,
        systemProgram: SystemProgram.programId,
        rent: SYSVAR_RENT_PUBKEY,
      })
      .rpc(),
  );
}
await run("allocation-funding", () =>
  program.methods
    .fundAllocations()
    .accountsStrict({
      startupAuthority: founder.publicKey,
      startupConfig: startup,
      allocationLedger: ledger,
      mintAuthority,
      mint,
      marketVault: vaults[0],
      startupReserveVault: vaults[1],
      communityReserveVault: vaults[2],
      lockedReserveVault: vaults[3],
      tokenProgram: TOKEN_PROGRAM_ID,
    })
    .rpc(),
);
await run("startup-finalization", () =>
  program.methods
    .finalizeStartup()
    .accountsStrict({
      startupAuthority: founder.publicKey,
      startupConfig: startup,
      allocationLedger: ledger,
      mintAuthority,
      mint,
      marketVault: vaults[0],
      startupReserveVault: vaults[1],
      communityReserveVault: vaults[2],
      lockedReserveVault: vaults[3],
      tokenProgram: TOKEN_PROGRAM_ID,
      clock: SYSVAR_CLOCK_PUBKEY,
    })
    .rpc(),
);
await run("beneficiary-token-account", () =>
  connection.sendTransaction(
    new Transaction().add(
      createAssociatedTokenAccountIdempotentInstruction(
        founder.publicKey,
        beneficiaryAta,
        beneficiary.publicKey,
        mint,
      ),
    ),
    [founder],
  ),
);
await run("market-allocation-distribution", () =>
  program.methods
    .distributeAllocation({ marketInventory: {} }, amount(25_000))
    .accountsStrict({
      startupAuthority: founder.publicKey,
      startupConfig: startup,
      allocationLedger: ledger,
      vaultAuthority: mintAuthority,
      mint,
      marketVault: vaults[0],
      startupReserveVault: vaults[1],
      communityReserveVault: vaults[2],
      destination: beneficiaryAta,
      tokenProgram: TOKEN_PROGRAM_ID,
    })
    .rpc(),
);

const scheduleId = randomBytes(32);
const schedule = pda(Buffer.from("vesting"), startup.toBuffer(), scheduleId);
const escrow = pda(
  Buffer.from("vesting-escrow"),
  startup.toBuffer(),
  scheduleId,
);
let chainNow;
for (let i = 0; i < 6 && chainNow == null; i++) {
  const slot = await connection.getSlot("confirmed");
  chainNow = await connection.getBlockTime(slot);
  if (chainNow == null)
    await new Promise((resolve) => setTimeout(resolve, 1_000));
}
if (chainNow == null)
  throw new Error("Could not obtain a Devnet block timestamp.");
const start = chainNow - 3_000;
const cliff = chainNow - 100;
const end = chainNow + 3_000;
await run("vesting-schedule-creation", () =>
  program.methods
    .createVestingSchedule(
      Array.from(scheduleId),
      amount(600_000),
      new BN(start),
      new BN(cliff),
      new BN(end),
    )
    .accountsStrict({
      startupAuthority: founder.publicKey,
      startupConfig: startup,
      allocationLedger: ledger,
      vaultAuthority: mintAuthority,
      mint,
      lockedReserveVault: vaults[3],
      vestingSchedule: schedule,
      beneficiary: beneficiary.publicKey,
      escrow,
      tokenProgram: TOKEN_PROGRAM_ID,
      systemProgram: SystemProgram.programId,
      rent: SYSVAR_RENT_PUBKEY,
    })
    .rpc(),
);
await run("vesting-activation", () =>
  program.methods
    .activateVestingSchedule()
    .accountsStrict({
      startupAuthority: founder.publicKey,
      startupConfig: startup,
      vestingSchedule: schedule,
    })
    .rpc(),
);

const beneficiaryWallet = {
  publicKey: beneficiary.publicKey,
  signTransaction: async (transaction) => {
    transaction.partialSign(beneficiary);
    return transaction;
  },
  signAllTransactions: async (transactions) =>
    transactions.map((transaction) => {
      transaction.partialSign(beneficiary);
      return transaction;
    }),
};
const beneficiaryProvider = new AnchorProvider(connection, beneficiaryWallet, {
  commitment: "confirmed",
  preflightCommitment: "confirmed",
});
const beneficiaryProgram = new Program(idl, beneficiaryProvider);
await ensureSpend();
const claimSignature = await beneficiaryProgram.methods
  .claimVested()
  .accountsStrict({
    beneficiary: beneficiary.publicKey,
    vestingSchedule: schedule,
    escrow,
    beneficiaryTokenAccount: beneficiaryAta,
    mint,
    tokenProgram: TOKEN_PROGRAM_ID,
  })
  .rpc();
const claimConfirmation = await connection.confirmTransaction(
  claimSignature,
  "confirmed",
);
if (claimConfirmation.value.err)
  throw new Error(
    `claim failed: ${JSON.stringify(claimConfirmation.value.err)}`,
  );
records["beneficiary-claim"] = claimSignature;

const [
  mintState,
  tokenState,
  scheduleState,
  escrowState,
  balances,
  endingBalance,
] = await Promise.all([
  getMint(connection, mint, "confirmed"),
  getAccount(connection, beneficiaryAta, "confirmed"),
  program.account.vestingSchedule.fetch(schedule),
  getAccount(connection, escrow, "confirmed"),
  Promise.all(
    vaults.map(async (vault) =>
      (await getAccount(connection, vault, "confirmed")).amount.toString(),
    ),
  ),
  connection.getBalance(founder.publicKey, "confirmed"),
]);
const spent = INITIAL_BALANCE - endingBalance;
if (spent > SPEND_CAP)
  throw new Error(
    "Actual expenditure exceeded the authorized cap; stop further operations.",
  );
process.stdout.write(
  JSON.stringify(
    {
      cluster: "devnet",
      programId: PROGRAM_ID.toBase58(),
      founder: founder.publicKey.toBase58(),
      startup: startup.toBase58(),
      startupIdHex: startupId.toString("hex"),
      mint: mint.toBase58(),
      vaults: vaults.map((key) => key.toBase58()),
      schedule: schedule.toBase58(),
      escrow: escrow.toBase58(),
      beneficiary: beneficiary.publicKey.toBase58(),
      beneficiaryTokenAccount: beneficiaryAta.toBase58(),
      signatures: records,
      claimSignature,
      supply: mintState.supply.toString(),
      mintAuthority: mintState.mintAuthority?.toBase58() ?? null,
      freezeAuthority: mintState.freezeAuthority?.toBase58() ?? null,
      allocationVaultBalances: balances,
      beneficiaryTokenBalance: tokenState.amount.toString(),
      scheduleClaimed: scheduleState.claimed.toString(),
      scheduleTotal: scheduleState.totalLocked.toString(),
      escrowBalance: escrowState.amount.toString(),
      spentLamports: spent,
      remainingLamports: endingBalance,
    },
    null,
    2,
  ) + "\n",
);
