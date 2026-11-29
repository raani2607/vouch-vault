import { generateKeyPairSync, sign } from "node:crypto";
import { describe, expect, it } from "vitest";
import { PublicKey } from "@solana/web3.js";
import { verifyWalletSignature } from "./growth-auth-crypto";

describe("Growth wallet challenge signature verification", () => {
  it("accepts a valid Ed25519 message signed by the claimed Solana wallet", () => {
    const { publicKey, privateKey } = generateKeyPairSync("ed25519");
    const rawKey = publicKey.export({ format: "der", type: "spki" }).subarray(-32);
    const wallet = new PublicKey(rawKey).toBase58();
    const message = "VouchVault Growth wallet ownership challenge\nNonce: one-time";
    const signature = sign(null, Buffer.from(message), privateKey);
    expect(verifyWalletSignature(wallet, message, signature)).toBe(true);
  });

  it("rejects a changed message, a different wallet and malformed signatures", () => {
    const first = generateKeyPairSync("ed25519");
    const second = generateKeyPairSync("ed25519");
    const wallet = new PublicKey(first.publicKey.export({ format: "der", type: "spki" }).subarray(-32)).toBase58();
    const otherWallet = new PublicKey(second.publicKey.export({ format: "der", type: "spki" }).subarray(-32)).toBase58();
    const message = "VouchVault Growth wallet ownership challenge";
    const signature = sign(null, Buffer.from(message), first.privateKey);
    expect(verifyWalletSignature(wallet, `${message}!`, signature)).toBe(false);
    expect(verifyWalletSignature(otherWallet, message, signature)).toBe(false);
    expect(verifyWalletSignature(wallet, message, new Uint8Array(63))).toBe(false);
    expect(verifyWalletSignature("not-a-wallet", message, signature)).toBe(false);
  });
});
