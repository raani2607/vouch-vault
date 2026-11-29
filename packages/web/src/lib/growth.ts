"use client";

import { AnchorProvider, Program, type Wallet } from "@anchor-lang/core";
import { Connection, PublicKey } from "@solana/web3.js";
import type { Transaction } from "@solana/web3.js";
import idl from "../generated/vouchvault_growth.json";
import type { VouchvaultGrowth } from "../generated/vouchvault_growth";
import { RPC_URL } from "./config";
import { reliableRpcFetch } from "./rpc-fetch";

export const GROWTH_PROGRAM_ID = new PublicKey(
  "CBaXRnfCpbwwoUb6dKdvkM4BdCcr2tkFGzo3aMjmQCZU",
);
export const growthConnection = new Connection(RPC_URL, {
  commitment: "confirmed",
  fetch: reliableRpcFetch,
  disableRetryOnRateLimit: true,
});

const readonlyWallet = {
  publicKey: PublicKey.default,
  signTransaction: async <T extends Transaction>(transaction: T) => transaction,
  signAllTransactions: async <T extends Transaction>(transactions: T[]) =>
    transactions,
} as unknown as Wallet;

export function growthProgram(wallet: Wallet = readonlyWallet) {
  return new Program<VouchvaultGrowth>(
    idl as VouchvaultGrowth,
    new AnchorProvider(growthConnection, wallet, {
      commitment: "confirmed",
      preflightCommitment: "confirmed",
    }),
  );
}

const seed = (value: string) => Buffer.from(value);
export const growthPda = (...seeds: Buffer[]) =>
  PublicKey.findProgramAddressSync(seeds, GROWTH_PROGRAM_ID)[0];
export const growthConfigPda = () => growthPda(seed("global"));
export const startupProfilePda = (wallet: PublicKey) =>
  growthPda(seed("startup"), wallet.toBuffer());
export const creatorProfilePda = (wallet: PublicKey) =>
  growthPda(seed("creator"), wallet.toBuffer());
export const campaignPda = (startup: PublicKey, id: bigint) => {
  const bytes = Buffer.alloc(8);
  bytes.writeBigUInt64LE(id);
  return growthPda(seed("campaign"), startup.toBuffer(), bytes);
};
export const proposalPda = (campaign: PublicKey, creator: PublicKey) =>
  growthPda(seed("proposal"), campaign.toBuffer(), creator.toBuffer());
