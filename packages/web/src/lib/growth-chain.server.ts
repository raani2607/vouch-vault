import "server-only";

import { BorshCoder, type Idl } from "@anchor-lang/core";
import { Connection, PublicKey } from "@solana/web3.js";
import growthIdl from "@/generated/vouchvault_growth.json";
import { RPC_URL, verifyConfiguredCluster } from "./config";

const connection = new Connection(RPC_URL, { commitment: "confirmed" });
export const GROWTH_PROGRAM_ID = new PublicKey(
  "CBaXRnfCpbwwoUb6dKdvkM4BdCcr2tkFGzo3aMjmQCZU",
);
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
  evidenceUrlHash: number[];
  evidenceContentHash: number[];
  creatorAccepted: boolean;
  state: Record<string, unknown>;
};

export async function readGrowthCampaign(addressValue: string) {
  const [entry] = await readGrowthCampaigns([addressValue]);
  if (!entry) throw new Error("Campaign account was not found.");
  return entry;
}

export async function readGrowthCampaigns(addressValues: string[]) {
  if (addressValues.length > 50)
    throw new Error("Too many campaign accounts requested.");
  const addresses = addressValues.map((value) => new PublicKey(value));
  await verifyConfiguredCluster(connection);
  const accounts = await connection.getMultipleAccountsInfo(
    addresses,
    "confirmed",
  );
  return addresses.map((address, index) => {
    const account = accounts[index];
    if (!account || !account.owner.equals(GROWTH_PROGRAM_ID)) return null;
    try {
      const campaign = coder.accounts.decode(
        "campaign",
        account.data,
      ) as OnChainCampaign;
      return { address, campaign };
    } catch {
      return null;
    }
  });
}

export async function verifyGrowthTransaction(
  signature: string,
  campaignPda: string,
) {
  await verifyConfiguredCluster(connection);
  const transaction = await connection.getTransaction(signature, {
    commitment: "confirmed",
    maxSupportedTransactionVersion: 0,
  });
  if (!transaction || !transaction.meta || transaction.meta.err) return false;
  if (!transaction.transaction.signatures.includes(signature)) return false;
  const keys = transaction.transaction.message.getAccountKeys({
    accountKeysFromLookups: transaction.meta.loadedAddresses,
  });
  let hasGrowthInstruction = false;
  for (const instruction of transaction.transaction.message
    .compiledInstructions) {
    if (keys.get(instruction.programIdIndex)?.equals(GROWTH_PROGRAM_ID))
      hasGrowthInstruction = true;
  }
  const campaign = new PublicKey(campaignPda);
  const referencesCampaign = Array.from({ length: keys.length }, (_, index) =>
    keys.get(index),
  ).some((key) => key?.equals(campaign));
  return hasGrowthInstruction && referencesCampaign;
}

export function asHex(bytes: readonly number[]) {
  return Buffer.from(bytes).toString("hex");
}

export function stateName(state: Record<string, unknown>) {
  return Object.keys(state)[0] ?? "unknown";
}
