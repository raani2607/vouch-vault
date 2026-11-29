import { createPublicKey, verify as verifySignature } from "node:crypto";
import { PublicKey } from "@solana/web3.js";

const ED25519_SPKI_PREFIX = Buffer.from("302a300506032b6570032100", "hex");

export function verifyWalletSignature(
  wallet: string,
  message: string,
  signature: Uint8Array,
) {
  let key: PublicKey;
  try {
    key = new PublicKey(wallet);
  } catch {
    return false;
  }
  if (signature.byteLength !== 64) return false;
  const publicKey = createPublicKey({
    key: Buffer.concat([ED25519_SPKI_PREFIX, key.toBytes()]),
    format: "der",
    type: "spki",
  });
  return verifySignature(null, Buffer.from(message, "utf8"), publicKey, signature);
}
