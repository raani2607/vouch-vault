import "server-only";

import { BorshCoder, type Idl } from "@anchor-lang/core";
import { Connection, PublicKey } from "@solana/web3.js";
import growthIdl from "@/generated/vouchvault_growth.json";
import { RPC_URL, verifyConfiguredCluster } from "./config";

const connection = new Connection(RPC_URL, { commitment: "confirmed" });
export const GROWTH_PROGRAM_ID = new PublicKey("CBaXRnfCpbwwoUb6dKdvkM4BdCcr2tkFGzo3aMjmQCZU");
const coder = new BorshCoder(growthIdl as Idl);

export type OnChainCampaign = {
  startup: PublicKey;
  creator: PublicKey;
  mint: PublicKey;
  termsHash: number[];
  settlementPolicyHash: number[];
  budget: { toString(): string };
  funded: { toString(): string };
  released: { toString(): string };
  refunded: { toString(): string };
  deadline: { toString(): string };
  reviewSeconds: { toString(): string };
  creatorAccepted: boolean;
  state: Record<string, unknown>;
};

export async function readGrowthCampaign(addressValue: string) {
  const [entry] = await readGrowthCampaigns([addressValue]);
  if (!entry) throw new Error("Campaign account was not found.");
  return entry;
}

export async function readGrowthCampaigns(addressValues: string[]) {
  if (addressValues.length > 50) throw new Error("Too many campaign accounts requested.");
  const addresses = addressValues.map((value) => new PublicKey(value));
  await verifyConfiguredCluster(connection);
  const accounts = await connection.getMultipleAccountsInfo(addresses, "confirmed");
  return addresses.map((address, index) => {
    const account = accounts[index];
    if (!account || !account.owner.equals(GROWTH_PROGRAM_ID)) return null;
    try {
      const campaign = coder.accounts.decode("campaign", account.data) as OnChainCampaign;
      return { address, campaign };
    } catch {
      return null;
    }
  });
}

export function asHex(bytes: readonly number[]) {
  return Buffer.from(bytes).toString("hex");
}

export function stateName(state: Record<string, unknown>) {
  return Object.keys(state)[0] ?? "unknown";
}
