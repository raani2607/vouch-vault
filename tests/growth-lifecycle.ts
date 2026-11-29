import {
  AnchorProvider,
  BN,
  Program,
  type Idl,
  setProvider,
} from "@anchor-lang/core";
import {
  ASSOCIATED_TOKEN_PROGRAM_ID,
  createAssociatedTokenAccount,
  createAssociatedTokenAccountIdempotent,
  createMint,
  getAccount,
  getAssociatedTokenAddressSync,
  getMint,
  mintTo,
  TOKEN_PROGRAM_ID,
  transfer,
} from "@solana/spl-token";
import { assert } from "chai";
import { readFileSync } from "node:fs";
import { Keypair, PublicKey, SystemProgram } from "@solana/web3.js";
import type { VouchvaultGrowth } from "../target/types/vouchvault_growth.js";

const provider = AnchorProvider.env();
setProvider(provider);
const idl = JSON.parse(
  readFileSync("target/idl/vouchvault_growth.json", "utf8"),
) as Idl;
const program = new Program<VouchvaultGrowth>(
  idl as VouchvaultGrowth,
  provider,
);
const payer = provider.wallet.payer!;
const pda = (...seeds: Buffer[]) =>
  PublicKey.findProgramAddressSync(seeds, program.programId)[0];
const hash = (n: number) => Array.from({ length: 32 }, (_, i) => (n + i) % 256);
const configPda = pda(Buffer.from("global"));
const startupPda = (key: PublicKey) =>
  pda(Buffer.from("startup"), key.toBuffer());
const creatorPda = (key: PublicKey) =>
  pda(Buffer.from("creator"), key.toBuffer());
const campaignPda = (startup: PublicKey, id: number) => {
  const encodedId = Buffer.alloc(8);
  encodedId.writeBigUInt64LE(BigInt(id));
  return pda(Buffer.from("campaign"), startup.toBuffer(), encodedId);
};
const proposalPda = (campaign: PublicKey, creator: PublicKey) =>
  pda(Buffer.from("proposal"), campaign.toBuffer(), creator.toBuffer());

async function airdrop(key: PublicKey) {
  const signature = await provider.connection.requestAirdrop(
    key,
    2_000_000_000,
  );
  const latest = await provider.connection.getLatestBlockhash("confirmed");
  await provider.connection.confirmTransaction(
    { signature, ...latest },
    "confirmed",
  );
}

async function expectFailure(promise: Promise<unknown>) {
  try {
    await promise;
  } catch {
    return;
  }
  assert.fail("Expected the Growth program to reject this instruction");
}

describe("VouchVault Growth local validator lifecycle", () => {
  it("funds, pays, disputes, refunds and rejects unauthorized or repeated settlement", async () => {
    const startup = Keypair.generate();
    const creator = Keypair.generate();
    const resolver = Keypair.generate();
    await Promise.all([airdrop(startup.publicKey), airdrop(creator.publicKey)]);

    const mint = await createMint(
      provider.connection,
      payer,
      provider.wallet.publicKey,
      null,
      6,
    );
    const startupTokens = await createAssociatedTokenAccount(
      provider.connection,
      payer,
      mint,
      startup.publicKey,
    );
    const creatorTokens = await createAssociatedTokenAccount(
      provider.connection,
      payer,
      mint,
      creator.publicKey,
    );
    await mintTo(
      provider.connection,
      payer,
      mint,
      startupTokens,
      payer,
      20_000_000,
    );
    const wrongMint = await createMint(
      provider.connection,
      payer,
      provider.wallet.publicKey,
      null,
      6,
    );
    const wrongStartupTokens = await createAssociatedTokenAccount(
      provider.connection,
      payer,
      wrongMint,
      startup.publicKey,
    );

    await program.methods
      .initializeConfig(resolver.publicKey)
      .accountsStrict({
        admin: provider.wallet.publicKey,
        config: configPda,
        mint,
        tokenProgram: TOKEN_PROGRAM_ID,
        systemProgram: SystemProgram.programId,
      })
      .rpc();
    await program.methods
      .createStartupProfile(hash(1))
      .accountsStrict({
        authority: startup.publicKey,
        profile: startupPda(startup.publicKey),
        systemProgram: SystemProgram.programId,
      })
      .signers([startup])
      .rpc();
    await program.methods
      .createCreatorProfile(hash(2))
      .accountsStrict({
        authority: creator.publicKey,
        profile: creatorPda(creator.publicKey),
        systemProgram: SystemProgram.programId,
      })
      .signers([creator])
      .rpc();

    const deadline =
      (await provider.connection.getBlockTime(
        await provider.connection.getSlot("confirmed"),
      ))! + 3_600;
    const wrongCampaign = campaignPda(startup.publicKey, 99);
    await expectFailure(
      program.methods
        .createCampaign(
          new BN(99),
          hash(31),
          hash(32),
          new BN(1_000_000),
          new BN(deadline),
          new BN(3_600),
        )
        .accountsStrict({
          startup: startup.publicKey,
          config: configPda,
          startupProfile: startupPda(startup.publicKey),
          mint: wrongMint,
          campaign: wrongCampaign,
          vault: getAssociatedTokenAddressSync(wrongMint, wrongCampaign, true),
          tokenProgram: TOKEN_PROGRAM_ID,
          associatedTokenProgram: ASSOCIATED_TOKEN_PROGRAM_ID,
          systemProgram: SystemProgram.programId,
        })
        .signers([startup])
        .rpc(),
    );
    const idPaid = 1;
    const paidCampaign = campaignPda(startup.publicKey, idPaid);
    const paidVault = getAssociatedTokenAddressSync(mint, paidCampaign, true);
    await createAssociatedTokenAccountIdempotent(
      provider.connection,
      payer,
      mint,
      paidCampaign,
      undefined,
      TOKEN_PROGRAM_ID,
      ASSOCIATED_TOKEN_PROGRAM_ID,
      true,
    );
    await transfer(
      provider.connection,
      payer,
      startupTokens,
      paidVault,
      startup,
      23,
    );
    await program.methods
      .createCampaign(
        new BN(idPaid),
        hash(3),
        hash(4),
        new BN(5_000_000),
        new BN(deadline),
        new BN(3_600),
      )
      .accountsStrict({
        startup: startup.publicKey,
        config: configPda,
        startupProfile: startupPda(startup.publicKey),
        mint,
        campaign: paidCampaign,
        vault: paidVault,
        tokenProgram: TOKEN_PROGRAM_ID,
        associatedTokenProgram: ASSOCIATED_TOKEN_PROGRAM_ID,
        systemProgram: SystemProgram.programId,
      })
      .signers([startup])
      .rpc();
    await program.methods
      .submitProposal(hash(5))
      .accountsStrict({
        creator: creator.publicKey,
        creatorProfile: creatorPda(creator.publicKey),
        authority: creator.publicKey,
        campaign: paidCampaign,
        proposal: proposalPda(paidCampaign, creator.publicKey),
        systemProgram: SystemProgram.programId,
      })
      .signers([creator])
      .rpc();
    await program.methods
      .selectCreator()
      .accountsStrict({
        startup: startup.publicKey,
        campaign: paidCampaign,
        proposal: proposalPda(paidCampaign, creator.publicKey),
      })
      .signers([startup])
      .rpc();
    await expectFailure(
      program.methods
        .acceptCampaignTerms()
        .accountsStrict({ creator: startup.publicKey, campaign: paidCampaign })
        .signers([startup])
        .rpc(),
    );
    await expectFailure(
      program.methods
        .fundCampaign()
        .accountsStrict({
          startup: startup.publicKey,
          config: configPda,
          campaign: paidCampaign,
          startupTokens,
          mint,
          vault: paidVault,
          tokenProgram: TOKEN_PROGRAM_ID,
          associatedTokenProgram: ASSOCIATED_TOKEN_PROGRAM_ID,
          systemProgram: SystemProgram.programId,
        })
        .signers([startup])
        .rpc(),
    );
    await program.methods
      .acceptCampaignTerms()
      .accountsStrict({ creator: creator.publicKey, campaign: paidCampaign })
      .signers([creator])
      .rpc();
    await expectFailure(
      program.methods
        .fundCampaign()
        .accountsStrict({
          startup: startup.publicKey,
          config: configPda,
          campaign: paidCampaign,
          startupTokens: wrongStartupTokens,
          mint,
          vault: paidVault,
          tokenProgram: TOKEN_PROGRAM_ID,
          associatedTokenProgram: ASSOCIATED_TOKEN_PROGRAM_ID,
          systemProgram: SystemProgram.programId,
        })
        .signers([startup])
        .rpc(),
    );
    await expectFailure(
      program.methods
        .fundCampaign()
        .accountsStrict({
          startup: startup.publicKey,
          config: configPda,
          campaign: paidCampaign,
          startupTokens,
          mint,
          vault: getAssociatedTokenAddressSync(
            mint,
            campaignPda(startup.publicKey, 98),
            true,
          ),
          tokenProgram: TOKEN_PROGRAM_ID,
          associatedTokenProgram: ASSOCIATED_TOKEN_PROGRAM_ID,
          systemProgram: SystemProgram.programId,
        })
        .signers([startup])
        .rpc(),
    );
    await program.methods
      .setPaused(true)
      .accountsStrict({ admin: provider.wallet.publicKey, config: configPda })
      .rpc();
    await expectFailure(
      program.methods
        .fundCampaign()
        .accountsStrict({
          startup: startup.publicKey,
          config: configPda,
          campaign: paidCampaign,
          startupTokens,
          mint,
          vault: paidVault,
          tokenProgram: TOKEN_PROGRAM_ID,
          associatedTokenProgram: ASSOCIATED_TOKEN_PROGRAM_ID,
          systemProgram: SystemProgram.programId,
        })
        .signers([startup])
        .rpc(),
    );
    await program.methods
      .setPaused(false)
      .accountsStrict({ admin: provider.wallet.publicKey, config: configPda })
      .rpc();
    await program.methods
      .fundCampaign()
      .accountsStrict({
        startup: startup.publicKey,
        config: configPda,
        campaign: paidCampaign,
        startupTokens,
        mint,
        vault: paidVault,
        tokenProgram: TOKEN_PROGRAM_ID,
        associatedTokenProgram: ASSOCIATED_TOKEN_PROGRAM_ID,
        systemProgram: SystemProgram.programId,
      })
      .signers([startup])
      .rpc();
    assert.equal(
      (await getAccount(provider.connection, paidVault)).amount,
      5_000_023n,
    );
    assert.equal((await getMint(provider.connection, mint)).decimals, 6);
    await transfer(
      provider.connection,
      payer,
      startupTokens,
      paidVault,
      startup,
      17,
    );

    await program.methods
      .submitEvidence(hash(6), hash(7))
      .accountsStrict({ creator: creator.publicKey, campaign: paidCampaign })
      .signers([creator])
      .rpc();
    await expectFailure(
      program.methods
        .acceptSubmission()
        .accountsStrict({
          startup: creator.publicKey,
          campaign: paidCampaign,
          vault: paidVault,
          creator: creator.publicKey,
          creatorTokens,
          mint,
          tokenProgram: TOKEN_PROGRAM_ID,
        })
        .signers([creator])
        .rpc(),
    );
    await program.methods
      .acceptSubmission()
      .accountsStrict({
        startup: startup.publicKey,
        campaign: paidCampaign,
        vault: paidVault,
        creator: creator.publicKey,
        creatorTokens,
        mint,
        tokenProgram: TOKEN_PROGRAM_ID,
      })
      .signers([startup])
      .rpc();
    assert.equal(
      (await getAccount(provider.connection, creatorTokens)).amount,
      5_000_000n,
    );
    assert.equal(
      (await getAccount(provider.connection, startupTokens)).amount,
      14_999_960n,
    );
    assert.equal(
      (await getAccount(provider.connection, paidVault)).amount,
      40n,
    );
    await expectFailure(
      program.methods
        .recoverUnsolicited()
        .accountsStrict({
          startup: creator.publicKey,
          campaign: paidCampaign,
          vault: paidVault,
          startupWallet: creator.publicKey,
          startupTokens: creatorTokens,
          mint,
          tokenProgram: TOKEN_PROGRAM_ID,
        })
        .signers([creator])
        .rpc(),
    );
    await program.methods
      .recoverUnsolicited()
      .accountsStrict({
        startup: startup.publicKey,
        campaign: paidCampaign,
        vault: paidVault,
        startupWallet: startup.publicKey,
        startupTokens,
        mint,
        tokenProgram: TOKEN_PROGRAM_ID,
      })
      .signers([startup])
      .rpc();
    assert.equal((await getAccount(provider.connection, paidVault)).amount, 0n);
    assert.equal(
      (await getAccount(provider.connection, startupTokens)).amount,
      15_000_000n,
    );
    await expectFailure(
      program.methods
        .acceptSubmission()
        .accountsStrict({
          startup: startup.publicKey,
          campaign: paidCampaign,
          vault: paidVault,
          creator: creator.publicKey,
          creatorTokens,
          mint,
          tokenProgram: TOKEN_PROGRAM_ID,
        })
        .signers([startup])
        .rpc(),
    );

    const idRefund = 2;
    const refundCampaign = campaignPda(startup.publicKey, idRefund);
    const refundVault = getAssociatedTokenAddressSync(
      mint,
      refundCampaign,
      true,
    );
    await program.methods
      .createCampaign(
        new BN(idRefund),
        hash(8),
        hash(9),
        new BN(2_000_000),
        new BN(deadline),
        new BN(3_600),
      )
      .accountsStrict({
        startup: startup.publicKey,
        config: configPda,
        startupProfile: startupPda(startup.publicKey),
        mint,
        campaign: refundCampaign,
        vault: refundVault,
        tokenProgram: TOKEN_PROGRAM_ID,
        associatedTokenProgram: ASSOCIATED_TOKEN_PROGRAM_ID,
        systemProgram: SystemProgram.programId,
      })
      .signers([startup])
      .rpc();
    await program.methods
      .submitProposal(hash(10))
      .accountsStrict({
        creator: creator.publicKey,
        creatorProfile: creatorPda(creator.publicKey),
        authority: creator.publicKey,
        campaign: refundCampaign,
        proposal: proposalPda(refundCampaign, creator.publicKey),
        systemProgram: SystemProgram.programId,
      })
      .signers([creator])
      .rpc();
    await program.methods
      .selectCreator()
      .accountsStrict({
        startup: startup.publicKey,
        campaign: refundCampaign,
        proposal: proposalPda(refundCampaign, creator.publicKey),
      })
      .signers([startup])
      .rpc();
    await program.methods
      .acceptCampaignTerms()
      .accountsStrict({ creator: creator.publicKey, campaign: refundCampaign })
      .signers([creator])
      .rpc();
    await program.methods
      .fundCampaign()
      .accountsStrict({
        startup: startup.publicKey,
        config: configPda,
        campaign: refundCampaign,
        startupTokens,
        mint,
        vault: refundVault,
        tokenProgram: TOKEN_PROGRAM_ID,
        associatedTokenProgram: ASSOCIATED_TOKEN_PROGRAM_ID,
        systemProgram: SystemProgram.programId,
      })
      .signers([startup])
      .rpc();
    await program.methods
      .submitEvidence(hash(11), hash(12))
      .accountsStrict({ creator: creator.publicKey, campaign: refundCampaign })
      .signers([creator])
      .rpc();
    await program.methods
      .disputeSubmission(hash(13))
      .accountsStrict({ startup: startup.publicKey, campaign: refundCampaign })
      .signers([startup])
      .rpc();
    await expectFailure(
      program.methods
        .resolveDisputeFallback()
        .accountsStrict({
          caller: creator.publicKey,
          campaign: refundCampaign,
          vault: refundVault,
          creator: creator.publicKey,
          creatorTokens,
          startup: startup.publicKey,
          startupTokens,
          mint,
          tokenProgram: TOKEN_PROGRAM_ID,
        })
        .signers([creator])
        .rpc(),
    );
    await expectFailure(
      program.methods
        .resolveDispute({ refundToStartup: {} }, hash(14))
        .accountsStrict({
          resolver: creator.publicKey,
          config: configPda,
          campaign: refundCampaign,
          vault: refundVault,
          creator: creator.publicKey,
          creatorTokens,
          startup: startup.publicKey,
          startupTokens,
          mint,
          tokenProgram: TOKEN_PROGRAM_ID,
        })
        .signers([creator])
        .rpc(),
    );
    await program.methods
      .resolveDispute({ refundToStartup: {} }, hash(14))
      .accountsStrict({
        resolver: resolver.publicKey,
        config: configPda,
        campaign: refundCampaign,
        vault: refundVault,
        creator: creator.publicKey,
        creatorTokens,
        startup: startup.publicKey,
        startupTokens,
        mint,
        tokenProgram: TOKEN_PROGRAM_ID,
      })
      .signers([resolver])
      .rpc();
    assert.equal(
      (await getAccount(provider.connection, refundVault)).amount,
      0n,
    );
    assert.equal(
      (await getAccount(provider.connection, startupTokens)).amount,
      15_000_000n,
    );
    const refunded = await program.account.campaign.fetch(refundCampaign);
    assert.equal(refunded.funded.toNumber(), 2_000_000);
    assert.equal(refunded.refunded.toNumber(), 2_000_000);
    assert.equal(refunded.released.toNumber(), 0);
    assert.equal(
      (
        await getAssociatedTokenAddressSync(mint, paidCampaign, true)
      ).toBase58(),
      paidVault.toBase58(),
    );
  });
});

after(async () => {
  const socket = provider.connection._rpcWebSocket;
  await new Promise<void>((resolve) => {
    const timer = setTimeout(resolve, 2_000);
    socket.once("close", () => {
      clearTimeout(timer);
      resolve();
    });
    socket.close();
  });
});
