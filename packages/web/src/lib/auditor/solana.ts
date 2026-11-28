import { Connection, PublicKey } from "@solana/web3.js";
import { reliableRpcFetch } from "../rpc-fetch";
import { TOKEN_PROGRAM_ID, getAccount, getMint } from "@solana/spl-token";
import idl from "../../generated/vouchvault_token.json";
import type { OnchainEvidence } from "./types";

const PROGRAM_ID = new PublicKey(
  "3RV7NRVSTabzrkuKywR3YNXazG8JSJcDo1v6BbD9Nwet",
);
const RPC = "https://api.devnet.solana.com";
const disc = (name: string) => {
  const account = (
    idl.accounts as Array<{ name: string; discriminator: number[] }>
  ).find((a) => a.name.toLowerCase() === name.toLowerCase());
  if (!account)
    throw new Error(`The generated IDL has no ${name} account discriminator.`);
  return Buffer.from(account.discriminator);
};
const u64 = (buf: Buffer, offset: number) =>
  buf.readBigUInt64LE(offset).toString();

export function decodeLedger(data: Buffer | Uint8Array) {
  const b = Buffer.from(data);
  const minimumSize = 283;
  if (b.length < minimumSize)
    throw new Error("The on-chain allocation ledger has an unexpected size.");
  const allocationOffset = 8 + 32 + 32 + 8 + 1;
  const vaultOffset = allocationOffset + 32;
  const distributedOffset = vaultOffset + 128 + 1 + 8;
  return {
    startup: new PublicKey(b.subarray(8, 40)),
    declaredSupplyBaseUnits: u64(b, 8 + 64),
    allocationsBaseUnits: {
      market_inventory: u64(b, allocationOffset),
      startup_reserve: u64(b, allocationOffset + 8),
      community_reserve: u64(b, allocationOffset + 16),
      locked_reserve: u64(b, allocationOffset + 24),
    },
    vaults: [0, 1, 2, 3].map(
      (index) =>
        new PublicKey(
          b.subarray(vaultOffset + index * 32, vaultOffset + (index + 1) * 32),
        ),
    ),
    distributedBaseUnits: {
      market_inventory: u64(b, distributedOffset),
      startup_reserve: u64(b, distributedOffset + 8),
      community_reserve: u64(b, distributedOffset + 16),
    },
  };
}

export async function getEvidence(
  mintAddress: string,
): Promise<OnchainEvidence> {
  const mint = new PublicKey(mintAddress);
  const connection = new Connection(RPC, {
    commitment: "confirmed",
    fetch: reliableRpcFetch,
    disableRetryOnRateLimit: true,
  });
  const mintState = await getMint(
    connection,
    mint,
    "confirmed",
    TOKEN_PROGRAM_ID,
  );
  const observedAt = new Date().toISOString();
  const evidence: OnchainEvidence = {
    cluster: "devnet",
    observedAt,
    mintAddress: mint.toBase58(),
    decimals: mintState.decimals,
    supplyBaseUnits: mintState.supply.toString(),
    mintAuthority: mintState.mintAuthority?.toBase58() ?? null,
    freezeAuthority: mintState.freezeAuthority?.toBase58() ?? null,
    explorerUrl: `https://explorer.solana.com/address/${mint.toBase58()}?cluster=devnet`,
  };
  const startups = await connection.getProgramAccounts(PROGRAM_ID, {
    commitment: "confirmed",
    filters: [
      {
        memcmp: {
          offset: 0,
          bytes: disc("startupConfig").toString("base64"),
          encoding: "base64",
        },
      },
      { memcmp: { offset: 72, bytes: mint.toBase58() } },
    ],
  });
  for (const startupRecord of startups) {
    const startup = startupRecord.pubkey;
    const startupInfo = startupRecord.account;
    const sb = Buffer.from(startupInfo.data);
    if (
      startupInfo.owner.toBase58() !== PROGRAM_ID.toBase58() ||
      sb.length < 105
    )
      throw new Error(
        "The startup account failed program ownership or size validation.",
      );
    const authority = new PublicKey(sb.subarray(40, 72));
    const startupId = sb.subarray(8, 40);
    const [ledger] = PublicKey.findProgramAddressSync(
      [Buffer.from("allocation"), authority.toBuffer(), startupId],
      PROGRAM_ID,
    );
    const ledgerInfo = await connection.getAccountInfo(ledger, "confirmed");
    if (!ledgerInfo) continue;
    if (ledgerInfo.owner.toBase58() !== PROGRAM_ID.toBase58())
      throw new Error(
        "The allocation ledger is not owned by the VouchVault program.",
      );
    const decoded = decodeLedger(ledgerInfo.data);
    if (!decoded.startup.equals(startup))
      throw new Error(
        "The allocation ledger is not linked to the startup account.",
      );
    const vaults = await Promise.all(
      [0, 1, 2, 3].map(async (i) => {
        const address = decoded.vaults[i];
        const tokenAccount = await getAccount(
          connection,
          address,
          "confirmed",
          TOKEN_PROGRAM_ID,
        );
        if (!tokenAccount.mint.equals(mint))
          throw new Error("A recorded allocation vault uses a different mint.");
        return {
          address: address.toBase58(),
          amountBaseUnits: tokenAccount.amount.toString(),
        };
      }),
    );
    const ledgerAddress = ledger.toBase58();
    evidence.startup = {
      address: startup.toBase58(),
      state: ["created", "funded", "finalized"][sb[104]] ?? "unknown",
      ledgerAddress,
      declaredSupplyBaseUnits: decoded.declaredSupplyBaseUnits,
      allocationsBaseUnits: decoded.allocationsBaseUnits,
      distributedBaseUnits: decoded.distributedBaseUnits,
      vaults,
    };
    break;
  }
  return evidence;
}
