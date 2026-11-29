"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { BN, type Wallet } from "@anchor-lang/core";
import {
  ASSOCIATED_TOKEN_PROGRAM_ID,
  createAssociatedTokenAccountIdempotentInstruction,
  getAccount,
  getAssociatedTokenAddressSync,
  TOKEN_PROGRAM_ID,
} from "@solana/spl-token";
import { WalletMultiButton } from "@solana/wallet-adapter-react-ui";
import { useConnection, useWallet } from "@solana/wallet-adapter-react";
import { PublicKey, SystemProgram, Transaction } from "@solana/web3.js";
import {
  growthProgram,
  growthConnection,
  GROWTH_PROGRAM_ID,
  growthConfigPda,
  startupProfilePda,
  creatorProfilePda,
  campaignPda,
  proposalPda,
} from "@/lib/growth";
import { CLUSTER, EXPLORER, verifyConfiguredCluster } from "@/lib/config";
import { campaignTermsPayload } from "@/lib/growth-terms";
import styles from "./growth.module.css";

type Config = {
  admin: PublicKey;
  resolver: PublicKey;
  mint: PublicKey;
  paused: boolean;
  version: number;
};

type Campaign = {
  startup: PublicKey;
  creator: PublicKey;
  mint: PublicKey;
  vault: PublicKey;
  id: BN;
  termsHash: number[];
  settlementPolicyHash: number[];
  creatorAcceptedTermsHash: number[];
  creatorAcceptedAt: BN;
  creatorAccepted: boolean;
  briefReferenceHash: number[];
  budget: BN;
  funded: BN;
  released: BN;
  refunded: BN;
  unaccountedTokens: BN;
  deadline: BN;
  reviewSeconds: BN;
  submittedAt: BN;
  evidenceUrlHash: number[];
  evidenceContentHash: number[];
  decisionHash: number[];
  disputeReasonHash: number[];
  decisionAt: BN;
  surplusRecovered: boolean;
  state: Record<string, unknown>;
};

type DiscoveryCampaign = {
  id: string;
  campaignPda: string;
  startupWallet: string;
  title: string;
  publicSummary: string;
  publicTerms: string;
  deliverableSpecification: Record<string, unknown>;
  termsVersion: string;
  termsHash: string;
  settlementPolicyHash: string;
  status: string;
  budgetBaseUnits: string;
  deadline: string;
  reviewSeconds: string;
  createdAt: string;
};

const hexHash = (hex: string) => {
  const normalized = hex.replace(/^0x/, "");
  if (!/^[0-9a-fA-F]{64}$/.test(normalized)) {
    throw new Error(
      "Enter a 32-byte SHA-256 hash as 64 hexadecimal characters.",
    );
  }
  return Array.from(Buffer.from(normalized, "hex"));
};
const hashText = async (value: string) =>
  Array.from(
    new Uint8Array(
      await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value)),
    ),
  );
const parseAmount = (value: string) => {
  const clean = value.trim();
  if (!/^\d+(\.\d{0,6})?$/.test(clean)) {
    throw new Error("Enter a non-negative vUSDC amount with up to 6 decimals.");
  }
  const [whole, fraction = ""] = clean.split(".");
  return BigInt(whole) * 1_000_000n + BigInt((fraction + "000000").slice(0, 6));
};
const formatAmount = (value: BN | bigint | number) => {
  const units = BigInt(value.toString());
  const whole = units / 1_000_000n;
  const fraction = (units % 1_000_000n)
    .toString()
    .padStart(6, "0")
    .replace(/0+$/, "");
  return fraction ? `${whole}.${fraction}` : whole.toString();
};
const stateName = (state: Record<string, unknown>) =>
  Object.keys(state)[0]
    ?.replace(/([A-Z])/g, " $1")
    .trim() ?? "Unknown";
const short = (key: string) => `${key.slice(0, 5)}…${key.slice(-5)}`;

export default function GrowthPage() {
  const { connection } = useConnection();
  const wallet = useWallet();
  const {
    publicKey,
    connected,
    signTransaction,
    signAllTransactions,
    signMessage,
    sendTransaction,
  } = wallet;
  const signer = useMemo(() => {
    if (!publicKey || !signTransaction || !signAllTransactions) return null;
    return { publicKey, signTransaction, signAllTransactions } as Wallet;
  }, [publicKey, signTransaction, signAllTransactions]);
  const program = useMemo(
    () => (signer ? growthProgram(signer) : null),
    [signer],
  );

  const [config, setConfig] = useState<Config | null>(null);
  const [growthDeployed, setGrowthDeployed] = useState<boolean | null>(null);
  const [campaignAddress, setCampaignAddress] = useState("");
  const [campaign, setCampaign] = useState<Campaign | null>(null);
  const [vaultBalance, setVaultBalance] = useState<bigint | null>(null);
  const [startupProfileReady, setStartupProfileReady] = useState(false);
  const [creatorProfileReady, setCreatorProfileReady] = useState(false);
  const [startupProfileRecordReady, setStartupProfileRecordReady] = useState(false);
  const [creatorProfileRecordReady, setCreatorProfileRecordReady] = useState(false);
  const [tokenBalance, setTokenBalance] = useState<bigint | null>(null);
  const [status, setStatus] = useState("Checking the Devnet deployment…");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [lastSignature, setLastSignature] = useState("");
  const [campaignId, setCampaignId] = useState("1");
  const [title, setTitle] = useState("");
  const [terms, setTerms] = useState("");
  const [publicSummary, setPublicSummary] = useState("");
  const [privateBrief, setPrivateBrief] = useState("");
  const [visibility, setVisibility] = useState<"private" | "public">("public");
  const [campaignDraftId, setCampaignDraftId] = useState<string | null>(null);
  const [discoveryCampaigns, setDiscoveryCampaigns] = useState<
    DiscoveryCampaign[]
  >([]);
  const [draftCampaigns, setDraftCampaigns] = useState<
    Array<Record<string, unknown>>
  >([]);
  const [discoveryError, setDiscoveryError] = useState("");
  const [budget, setBudget] = useState("");
  const [deadlineDays, setDeadlineDays] = useState("7");
  const [reviewHours, setReviewHours] = useState("48");
  const [creatorWallet, setCreatorWallet] = useState("");
  const [proposalNote, setProposalNote] = useState("");
  const [evidenceUrl, setEvidenceUrl] = useState("");
  const [decisionReason, setDecisionReason] = useState("");
  const [authenticatedWallet, setAuthenticatedWallet] = useState<string | null>(
    null,
  );
  const [authStatus, setAuthStatus] = useState(
    "Wallet signature session not started.",
  );
  const [authBusy, setAuthBusy] = useState(false);
  const [startupDisplayName, setStartupDisplayName] = useState("");
  const [creatorDisplayName, setCreatorDisplayName] = useState("");
  const [applicationContent, setApplicationContent] = useState("");
  const [creatorApplication, setCreatorApplication] = useState<{
    application_state: string;
  } | null>(null);
  const [campaignApplications, setCampaignApplications] = useState<
    Array<{
      creator_wallet: string;
      application_content: string;
      application_state: string;
    }>
  >([]);
  const [evidenceRecords, setEvidenceRecords] = useState<
    Array<{
      id: string;
      canonical_url: string;
      retrieved_at: string | null;
      content_hash: string | null;
      verification_status: string;
      retrieval_error: string | null;
      ai_review?: Record<string, unknown>;
    }>
  >([]);
  const [aiReviewBusy, setAiReviewBusy] = useState(false);
  const [campaignReports, setCampaignReports] = useState<Array<{
    id: string;
    transaction_signatures: string[];
    on_chain_state_snapshot: Record<string, unknown>;
    settlement_refund_information: Record<string, unknown>;
    generated_at: string;
  }>>([]);
  const [currentTime, setCurrentTime] = useState(0);

  useEffect(() => {
    const update = () => setCurrentTime(Math.floor(Date.now() / 1000));
    update();
    const timer = window.setInterval(update, 15_000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!publicKey) {
      setAuthenticatedWallet(null);
      setAuthStatus("Connect a wallet to authenticate.");
      return;
    }
    let active = true;
    void fetch("/api/growth/auth/session", { cache: "no-store" })
      .then((response) => response.json())
      .then((session: { authenticated?: boolean; wallet?: string }) => {
        if (!active) return;
        if (session.authenticated && session.wallet === publicKey.toBase58()) {
          setAuthenticatedWallet(session.wallet);
          setAuthStatus("Wallet ownership verified for this browser session.");
        } else {
          setAuthenticatedWallet(null);
          setAuthStatus(
            "Sign a one-time challenge to unlock private workspace features.",
          );
        }
      })
      .catch(
        () => active && setAuthStatus("Could not check the wallet session."),
      );
    return () => {
      active = false;
    };
  }, [publicKey]);

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const response = await fetch("/api/growth/campaigns?limit=12", {
          cache: "no-store",
        });
        const result = (await response.json()) as {
          campaigns?: DiscoveryCampaign[];
          error?: string;
        };
        if (!response.ok)
          throw new Error(result.error ?? "Campaign discovery is unavailable.");
        if (active) setDiscoveryCampaigns(result.campaigns ?? []);
        if (authenticatedWallet) {
          const ownResponse = await fetch("/api/growth/campaigns?mine=1", {
            cache: "no-store",
          });
          const ownResult = (await ownResponse.json()) as {
            campaigns?: Array<Record<string, unknown>>;
          };
          if (active && ownResponse.ok)
            setDraftCampaigns(ownResult.campaigns ?? []);
        } else if (active) setDraftCampaigns([]);
      } catch (cause) {
        if (active)
          setDiscoveryError(
            cause instanceof Error
              ? cause.message
              : "Campaign discovery is unavailable.",
          );
      }
    })();
    return () => {
      active = false;
    };
  }, [authenticatedWallet]);

  const signInToGrowth = async () => {
    if (!publicKey || !signMessage) {
      setAuthStatus("This wallet does not support message signing.");
      return;
    }
    setAuthBusy(true);
    setAuthStatus("Requesting a short-lived wallet challenge…");
    try {
      const challengeResponse = await fetch("/api/growth/auth/challenge", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ wallet: publicKey.toBase58() }),
      });
      const challenge = (await challengeResponse.json()) as {
        message?: string;
        nonce?: string;
        error?: string;
      };
      if (!challengeResponse.ok || !challenge.message || !challenge.nonce)
        throw new Error(
          challenge.error ?? "Could not create a sign-in challenge.",
        );
      const signature = await signMessage(
        new TextEncoder().encode(challenge.message),
      );
      const verifyResponse = await fetch("/api/growth/auth/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          wallet: publicKey.toBase58(),
          nonce: challenge.nonce,
          signature: Buffer.from(signature).toString("base64url"),
        }),
      });
      const result = (await verifyResponse.json()) as {
        wallet?: string;
        error?: string;
      };
      if (!verifyResponse.ok || result.wallet !== publicKey.toBase58())
        throw new Error(
          result.error ?? "Wallet signature verification failed.",
        );
      setAuthenticatedWallet(result.wallet);
      setAuthStatus(
        "Wallet ownership verified. Session expires after one hour.",
      );
    } catch (cause) {
      setAuthenticatedWallet(null);
      setAuthStatus(
        cause instanceof Error ? cause.message : "Wallet sign-in failed.",
      );
    } finally {
      setAuthBusy(false);
    }
  };

  const signOutOfGrowth = async () => {
    setAuthBusy(true);
    try {
      await fetch("/api/growth/auth/session", { method: "DELETE" });
      setAuthenticatedWallet(null);
      setAuthStatus("Wallet session ended.");
    } finally {
      setAuthBusy(false);
    }
  };

  const refresh = useCallback(async () => {
    setError("");
    try {
      await verifyConfiguredCluster(growthConnection);
      const info = await connection.getAccountInfo(
        GROWTH_PROGRAM_ID,
        "confirmed",
      );
      setGrowthDeployed(Boolean(info?.executable));
      if (!signer) {
        setConfig(null);
        setStatus("Connect a wallet to inspect Growth accounts.");
        return;
      }
      const client = program ?? growthProgram(signer);
      const currentConfig = (await client.account.globalConfig.fetchNullable(
        growthConfigPda(),
      )) as Config | null;
      setConfig(currentConfig);
      if (!currentConfig) {
        setStatus(
          info?.executable
            ? "Growth is deployed, but not initialized."
            : "Growth has not been deployed to this cluster.",
        );
        return;
      }
      const [startupProfile, creatorProfile, tokenAccount] = await Promise.all([
        client.account.startupProfile.fetchNullable(
          startupProfilePda(publicKey!),
        ),
        client.account.creatorProfile.fetchNullable(
          creatorProfilePda(publicKey!),
        ),
        getAccount(
          connection,
          getAssociatedTokenAddressSync(currentConfig.mint, publicKey!),
        ).catch(() => null),
      ]);
      setStartupProfileReady(Boolean(startupProfile));
      setCreatorProfileReady(Boolean(creatorProfile));
      setTokenBalance(tokenAccount?.amount ?? null);
      setStatus("Growth state loaded from Devnet RPC.");
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Could not load Growth state.",
      );
      setStatus("RPC check failed.");
    }
  }, [connection, program, publicKey, signer]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useEffect(() => {
    if (!campaignAddress || !authenticatedWallet) {
      setCampaignApplications([]);
      setCreatorApplication(null);
      return;
    }
    let active = true;
    void fetch(
      `/api/growth/campaigns/${encodeURIComponent(campaignAddress)}/applications`,
      { cache: "no-store" },
    )
      .then(async (response) => {
        const result = (await response.json()) as {
          applications?: Array<{
            creator_wallet: string;
            application_content: string;
            application_state: string;
          }>;
        };
        if (!active || !response.ok) return;
        const applications = result.applications ?? [];
        setCampaignApplications(applications);
        setCreatorApplication(
          applications.find(
            (application) =>
              application.creator_wallet === authenticatedWallet,
          ) ?? null,
        );
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [campaignAddress, authenticatedWallet]);

  useEffect(() => {
    if (!campaignAddress || !authenticatedWallet) {
      setCampaignReports([]);
      return;
    }
    let active = true;
    void fetch(`/api/growth/campaigns/${encodeURIComponent(campaignAddress)}/report`, { cache: "no-store" })
      .then(async (response) => {
        const result = await response.json() as { reports?: typeof campaignReports };
        if (active && response.ok) setCampaignReports(result.reports ?? []);
      })
      .catch(() => {});
    return () => { active = false; };
  }, [campaignAddress, authenticatedWallet]);

  useEffect(() => {
    if (!campaignAddress || !authenticatedWallet) {
      setEvidenceRecords([]);
      return;
    }
    let active = true;
    void fetch(
      `/api/growth/campaigns/${encodeURIComponent(campaignAddress)}/evidence`,
      { cache: "no-store" },
    )
      .then(async (response) => {
        const result = (await response.json()) as {
          evidence?: typeof evidenceRecords;
        };
        if (active && response.ok) setEvidenceRecords(result.evidence ?? []);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [campaignAddress, authenticatedWallet]);

  useEffect(() => {
    if (!authenticatedWallet) {
      setStartupProfileRecordReady(false);
      setCreatorProfileRecordReady(false);
      return;
    }
    let active = true;
    void fetch("/api/growth/profiles", { cache: "no-store" })
      .then(async (response) => {
        const result = await response.json() as { startup?: unknown; creator?: unknown };
        if (!active || !response.ok) return;
        setStartupProfileRecordReady(Boolean(result.startup));
        setCreatorProfileRecordReady(Boolean(result.creator));
      })
      .catch(() => {});
    return () => { active = false; };
  }, [authenticatedWallet]);

  const execute = async (
    label: string,
    action: () => Promise<string | void>,
    reconcileReport = true,
  ) => {
    if (busy) return;
    setBusy(true);
    setError("");
    setStatus(`${label}… approve the wallet transaction when prompted.`);
    try {
      const signature = await action();
      if (signature) setLastSignature(signature);
      if (signature && reconcileReport && campaignAddress.trim()) {
        const reportResponse = await fetch(
          `/api/growth/campaigns/${encodeURIComponent(campaignAddress.trim())}/report`,
          {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ signature }),
          },
        );
        if (!reportResponse.ok) {
          const reportResult = (await reportResponse.json()) as {
            error?: string;
          };
          setError(
            `Transaction succeeded on-chain (${signature}), but report reconciliation failed: ${reportResult.error ?? "retry the saved campaign report"}`,
          );
        }
      }
      setStatus(`${label} confirmed on ${CLUSTER}.`);
      await refresh();
      if (campaignAddress.trim()) await loadCampaign();
      if (campaignAddress.trim() && authenticatedWallet) {
        const response = await fetch(`/api/growth/campaigns/${encodeURIComponent(campaignAddress.trim())}/report`, { cache: "no-store" });
        const result = await response.json() as { reports?: typeof campaignReports };
        if (response.ok) setCampaignReports(result.reports ?? []);
      }
      return signature;
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "The wallet action failed.",
      );
      setStatus(`${label} was not completed.`);
    } finally {
      setBusy(false);
    }
  };

  const runSafely = (action: () => Promise<unknown>) => {
    void action().catch((cause: unknown) => {
      setError(
        cause instanceof Error
          ? cause.message
          : "The requested action could not be prepared.",
      );
    });
  };

  const createProfile = async (role: "startup" | "creator") => {
    if (!program || !publicKey) return;
    if (authenticatedWallet !== publicKey.toBase58())
      throw new Error("Verify wallet ownership before saving a profile.");
    const profileExistsOnChain = role === "startup" ? startupProfileReady : creatorProfileReady;
    let signature: string | void = undefined;
    if (!profileExistsOnChain) {
      signature = await execute(`Creating ${role} profile`, async () => {
        const hash = await hashText(`${role}:${publicKey.toBase58()}`);
        const instruction =
          role === "startup"
            ? program.methods.createStartupProfile(hash).accountsStrict({
                authority: publicKey,
                profile: startupProfilePda(publicKey),
                systemProgram: SystemProgram.programId,
              })
            : program.methods.createCreatorProfile(hash).accountsStrict({
                authority: publicKey,
                profile: creatorProfilePda(publicKey),
                systemProgram: SystemProgram.programId,
              });
        return instruction.rpc();
      }, false);
      if (!signature) return;
    }
    const response = await fetch("/api/growth/profiles", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        role,
        displayName:
          (role === "startup" ? startupDisplayName : creatorDisplayName).trim() ||
          `${role === "startup" ? "Startup" : "Creator"} ${short(publicKey.toBase58())}`,
        description: "",
      }),
    });
    const result = (await response.json()) as { error?: string };
    if (!response.ok)
      throw new Error(
        signature
          ? `Profile transaction succeeded on-chain (${signature}), but profile persistence failed: ${result.error ?? "retry saving the profile"}`
          : result.error ?? "Profile persistence failed.",
      );
    if (role === "startup") setStartupProfileRecordReady(true);
    else setCreatorProfileRecordReady(true);
  };

  const applyToCampaign = async () => {
    if (!campaignAddress || !creatorProfileReady || !authenticatedWallet)
      throw new Error("Authenticate and save a creator profile before applying.");
    const response = await fetch(
      `/api/growth/campaigns/${encodeURIComponent(campaignAddress)}/applications`,
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          content:
            applicationContent.trim() ||
            proposalNote.trim() ||
            "I would like to discuss this campaign deliverable.",
        }),
      },
    );
    const result = (await response.json()) as {
      error?: string;
      application?: { application_state: string };
    };
    if (!response.ok) throw new Error(result.error ?? "Application failed.");
    setCreatorApplication(result.application ?? { application_state: "pending" });
    setCampaignApplications((current) => {
      const own = current.filter(
        (application) => application.creator_wallet !== authenticatedWallet,
      );
      return [
        ...own,
        {
          creator_wallet: authenticatedWallet,
          application_content: applicationContent,
          application_state: result.application?.application_state ?? "pending",
        },
      ];
    });
  };

  const reviewCreatorApplication = async (
    creator: string,
    decision: "approved" | "rejected",
  ) => {
    if (!campaignAddress) return;
    const response = await fetch(
      `/api/growth/campaigns/${encodeURIComponent(campaignAddress)}/applications`,
      {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ creatorWallet: creator, decision }),
      },
    );
    const result = (await response.json()) as {
      error?: string;
      application?: { application_state: string };
    };
    if (!response.ok) throw new Error(result.error ?? "Application review failed.");
    setCampaignApplications((current) =>
      current.map((application) =>
        application.creator_wallet === creator
          ? { ...application, application_state: decision }
          : application,
      ),
    );
  };

  const requestAiEvidenceReview = async () => {
    const targetEvidence = evidenceRecords.find(
      (item) => item.retrieved_at && item.content_hash,
    );
    if (!campaignAddress || !targetEvidence)
      throw new Error("Submit or load a retrieved evidence record first.");
    setAiReviewBusy(true);
    try {
      const response = await fetch(
        `/api/growth/campaigns/${encodeURIComponent(campaignAddress)}/evidence/${encodeURIComponent(targetEvidence.id)}/ai-review`,
        { method: "POST", headers: { "content-type": "application/json" }, body: "{}" },
      );
      const result = (await response.json()) as {
        error?: string;
        aiReview?: Record<string, unknown>;
      };
      if (!response.ok) throw new Error(result.error ?? "AI explanation is unavailable.");
      setEvidenceRecords((current) =>
        current.map((item) =>
          item.id === targetEvidence.id
            ? { ...item, ai_review: result.aiReview }
            : item,
        ),
      );
    } finally {
      setAiReviewBusy(false);
    }
  };

  const ensureAta = async (mint: PublicKey, owner: PublicKey) => {
    if (!publicKey || !sendTransaction)
      throw new Error("This wallet cannot submit transactions.");
    const ata = getAssociatedTokenAddressSync(mint, owner, true);
    if (await connection.getAccountInfo(ata, "confirmed")) return ata;
    const ix = createAssociatedTokenAccountIdempotentInstruction(
      publicKey,
      ata,
      owner,
      mint,
      TOKEN_PROGRAM_ID,
      ASSOCIATED_TOKEN_PROGRAM_ID,
    );
    const transaction = new Transaction().add(ix);
    const signature = await sendTransaction(transaction, connection);
    const latest = await connection.getLatestBlockhash("confirmed");
    await connection.confirmTransaction({ signature, ...latest }, "confirmed");
    setLastSignature(signature);
    return ata;
  };

  const createCampaign = async () => {
    if (!program || !publicKey || !config) return;
    const id = BigInt(campaignId);
    const baseUnits = parseAmount(budget);
    const titleText = title.trim();
    const termsText = terms.trim();
    if (!titleText || !termsText)
      throw new Error(
        "Add a campaign title and complete terms before creating the campaign.",
      );
    if (!startupProfileReady)
      throw new Error("Create the startup wallet profile first.");
    if (authenticatedWallet !== publicKey.toBase58())
      throw new Error(
        "Sign in with this wallet before saving a private campaign draft.",
      );
    const deadline =
      Math.floor(Date.now() / 1000) + Number(deadlineDays) * 86_400;
    const reviewSeconds = Number(reviewHours) * 3_600;
    const agreement = campaignTermsPayload({
      resolver: config.resolver.toBase58(),
      title: titleText,
      terms: termsText,
      budgetBaseUnits: baseUnits.toString(),
      deadline: deadline.toString(),
      reviewSeconds: reviewSeconds.toString(),
    });
    const [termsHash, briefHash] = await Promise.all([
      hashText(agreement),
      hashText(termsText),
    ]);
    const draftResponse = await fetch("/api/growth/campaigns", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: titleText,
        publicSummary,
        publicTerms: termsText,
        privateBrief,
        visibility,
        resolver: config.resolver.toBase58(),
        budgetBaseUnits: baseUnits.toString(),
        deadline: deadline.toString(),
        reviewSeconds: reviewSeconds.toString(),
        deliverableSpecification: { checklist: termsText },
      }),
    });
    const draftResult = (await draftResponse.json()) as {
      draft?: { id?: string };
      termsHash?: string;
      error?: string;
    };
    if (!draftResponse.ok || !draftResult.draft?.id)
      throw new Error(
        draftResult.error ??
          "Campaign draft could not be saved before the transaction.",
      );
    if (draftResult.termsHash !== Buffer.from(termsHash).toString("hex"))
      throw new Error(
        "Server campaign terms hash does not match the local campaign terms.",
      );
    const draftId = draftResult.draft.id;
    setCampaignDraftId(draftId);
    localStorage.setItem(
      `vouchvault-growth-draft:${draftId}`,
      "pending-chain-link",
    );
    const idempotentCampaignAddress = campaignPda(publicKey, id);
    const signature = await execute("Creating campaign", async () => {
      const address = idempotentCampaignAddress;
      const vault = getAssociatedTokenAddressSync(config.mint, address, true);
      return program.methods
        .createCampaign(
          new BN(id.toString()),
          termsHash,
          briefHash,
          new BN(baseUnits.toString()),
          new BN(deadline),
          new BN(reviewSeconds),
        )
        .accountsStrict({
          startup: publicKey,
          config: growthConfigPda(),
          startupProfile: startupProfilePda(publicKey),
          mint: config.mint,
          campaign: address,
          vault,
          tokenProgram: TOKEN_PROGRAM_ID,
          associatedTokenProgram: ASSOCIATED_TOKEN_PROGRAM_ID,
          systemProgram: SystemProgram.programId,
        })
        .rpc()
        .then(async (signature) => {
          setCampaignAddress(address.toBase58());
          setCampaign(
            (await program.account.campaign.fetch(address)) as Campaign,
          );
          setVaultBalance(0n);
          return signature;
        });
    });
    if (!signature) return;
    const address = idempotentCampaignAddress.toBase58();
    const linked = await reconcileCampaignMetadata(address, draftId);
    if (linked) {
      const reportResponse = await fetch(
        `/api/growth/campaigns/${encodeURIComponent(address)}/report`,
        {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ signature }),
        },
      );
      if (!reportResponse.ok) {
        const result = (await reportResponse.json()) as { error?: string };
        setError(
          `Campaign exists on-chain (${signature}), but its report could not be saved: ${result.error ?? "retry report reconciliation"}`,
        );
      }
    }
  };

  const reconcileCampaignMetadata = async (
    address = campaignAddress,
    draftId = campaignDraftId,
  ) => {
    if (!address || !draftId)
      throw new Error(
        "Campaign draft and PDA are required for reconciliation.",
      );
    try {
      const linked = await fetch(`/api/growth/campaigns/${draftId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          campaignPda: address,
          publish: visibility === "public",
        }),
      });
      const linkedResult = (await linked.json()) as { error?: string };
      if (!linked.ok)
        throw new Error(linkedResult.error ?? "Metadata link failed.");
      localStorage.removeItem(`vouchvault-growth-draft:${draftId}`);
      setStatus(
        visibility === "public"
          ? "Campaign created on-chain and published after reconciliation."
          : "Campaign created on-chain and reconciled as a private draft.",
      );
      setDiscoveryError("");
      const listing = await fetch("/api/growth/campaigns?limit=12", {
        cache: "no-store",
      });
      if (listing.ok) {
        const result = (await listing.json()) as {
          campaigns?: DiscoveryCampaign[];
        };
        setDiscoveryCampaigns(result.campaigns ?? []);
      }
      return true;
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Metadata link failed.",
      );
      setStatus(
        `Campaign exists on-chain at ${address}, but its database record is not linked. Reconcile this draft before publishing.`,
      );
      return false;
    }
  };

  const submitProposal = async () => {
    if (!program || !publicKey || !campaignAddress || !creatorProfileReady)
      throw new Error(
        "Create a creator profile and enter a campaign address first.",
      );
    const proposalText =
      proposalNote.trim() || `proposal:${publicKey.toBase58()}`;
    const persisted = await fetch(
      `/api/growth/campaigns/${encodeURIComponent(campaignAddress)}/proposals`,
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          content: proposalText,
          deliverables: { description: proposalText },
          terms: {},
        }),
      },
    );
    const persistedResult = (await persisted.json()) as { error?: string };
    if (!persisted.ok)
      throw new Error(persistedResult.error ?? "Proposal could not be saved.");
    await execute("Submitting proposal hash", async () => {
      const address = new PublicKey(campaignAddress);
      const proposalHash = await hashText(proposalText);
      return program.methods
        .submitProposal(proposalHash)
        .accountsStrict({
          creator: publicKey,
          creatorProfile: creatorProfilePda(publicKey),
          authority: publicKey,
          campaign: address,
          proposal: proposalPda(address, publicKey),
          systemProgram: SystemProgram.programId,
        })
        .rpc();
    });
  };

  const selectCreator = async () => {
    if (!program || !publicKey || !campaignAddress) return;
    const address = new PublicKey(campaignAddress);
    const creator = new PublicKey(creatorWallet.trim());
    await execute("Selecting creator", async () => {
      const signature = await program.methods
        .selectCreator()
        .accountsStrict({
          startup: publicKey,
          campaign: address,
          proposal: proposalPda(address, creator),
        })
        .rpc();
      const response = await fetch(
        `/api/growth/campaigns/${encodeURIComponent(campaignAddress)}/proposals`,
      );
      const result = (await response.json()) as {
        proposals?: Array<{ id: string; creator_wallet: string }>;
      };
      const proposal = result.proposals?.find(
        (item) => item.creator_wallet === creator.toBase58(),
      );
      if (!proposal)
        throw new Error(
          `Creator selection succeeded on-chain (${signature}) but no matching saved proposal was found. Refresh proposals and reconcile the campaign.`,
        );
      const saved = await fetch(
        `/api/growth/campaigns/${encodeURIComponent(campaignAddress)}/proposals`,
        {
          method: "PATCH",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            proposalId: proposal.id,
            creatorWallet: creator.toBase58(),
            signature,
          }),
        },
      );
      const savedResult = (await saved.json()) as { error?: string };
      if (!saved.ok)
        throw new Error(
          `Creator selection succeeded on-chain (${signature}) but database reconciliation failed: ${savedResult.error ?? "unknown error"}. Retry selection reconciliation.`,
        );
      return signature;
    });
  };

  const acceptCampaignTerms = async () => {
    if (!program || !publicKey || !campaignAddress || !campaign) return;
    if (!campaign.creator.equals(publicKey))
      throw new Error(
        "Only the selected creator wallet can accept these terms.",
      );
    if (!config || !title.trim() || !terms.trim())
      throw new Error(
        "Review the complete title and campaign terms before accepting.",
      );
    const presentedTerms = campaignTermsPayload({
      resolver: config.resolver.toBase58(),
      title,
      terms,
      budgetBaseUnits: campaign.budget.toString(),
      deadline: campaign.deadline.toString(),
      reviewSeconds: campaign.reviewSeconds.toString(),
    });
    const reviewedHash = await hashText(presentedTerms);
    if (reviewedHash.some((byte, index) => byte !== campaign.termsHash[index]))
      throw new Error(
        "The entered terms do not match the immutable on-chain terms hash. Get and verify the complete terms before accepting.",
      );
    await execute("Accepting immutable campaign terms", async () => {
      return program.methods
        .acceptCampaignTerms()
        .accountsStrict({
          creator: publicKey,
          campaign: new PublicKey(campaignAddress),
        })
        .rpc();
    });
  };

  const fundCampaign = async () => {
    if (!program || !publicKey || !config || !campaign || !sendTransaction)
      return;
    const amount = BigInt(campaign.budget.toString());
    if (tokenBalance === null || tokenBalance < amount)
      throw new Error(
        "The connected startup wallet's vUSDC ATA is missing or has insufficient balance.",
      );
    await execute("Funding test escrow", async () => {
      const startupTokens = await ensureAta(config.mint, publicKey);
      const address = new PublicKey(campaignAddress);
      const vault = getAssociatedTokenAddressSync(config.mint, address, true);
      return program.methods
        .fundCampaign()
        .accountsStrict({
          startup: publicKey,
          config: growthConfigPda(),
          campaign: address,
          startupTokens,
          mint: config.mint,
          vault,
          tokenProgram: TOKEN_PROGRAM_ID,
          associatedTokenProgram: ASSOCIATED_TOKEN_PROGRAM_ID,
          systemProgram: SystemProgram.programId,
        })
        .rpc();
    });
  };

  const submitEvidence = async () => {
    if (!program || !publicKey || !campaignAddress) return;
    const response = await fetch(
      `/api/growth/campaigns/${encodeURIComponent(campaignAddress)}/evidence`,
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          url: evidenceUrl.trim(),
          evidenceType: "campaign_deliverable",
        }),
      },
    );
    const result = (await response.json()) as {
      error?: string;
      retrievalError?: string | null;
      canonicalUrl?: string;
      onChainContentHash?: string | null;
      chainSubmissionReady?: boolean;
      evidence?: {
        id: string;
        canonical_url: string;
        retrieved_at: string | null;
        content_hash: string | null;
        verification_status: string;
        retrieval_error: string | null;
      };
    };
    if (!response.ok && response.status !== 202)
      throw new Error(
        result.error ?? "Evidence could not be retrieved or persisted.",
      );
    if (result.evidence?.id) {
      setEvidenceRecords((current) => [
        result.evidence as (typeof current)[number],
        ...current.filter((item) => item.id !== result.evidence?.id),
      ]);
    }
    if (!result.chainSubmissionReady || !result.onChainContentHash)
      throw new Error(
        `Evidence submission was saved, but retrieval failed: ${result.retrievalError ?? "retry the URL retrieval before the on-chain submission"}`,
      );
    const signature = await execute("Submitting evidence hashes", async () => {
      const urlHash = await hashText(result.canonicalUrl!);
      const contentHash = hexHash(result.onChainContentHash!);
      return program.methods
        .submitEvidence(urlHash, contentHash)
        .accountsStrict({
          creator: publicKey,
          campaign: new PublicKey(campaignAddress),
        })
        .rpc();
    });
    if (!signature) return;
    const saved = await fetch(
      `/api/growth/campaigns/${encodeURIComponent(campaignAddress)}/evidence`,
      {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ evidenceId: result.evidence?.id, signature }),
      },
    );
    const savedResult = (await saved.json()) as { error?: string };
    if (!saved.ok)
      throw new Error(
        `Evidence transaction succeeded on-chain (${signature}) but reconciliation failed: ${savedResult.error ?? "retry the evidence save"}`,
      );
  };

  const review = async (decision: "accept" | "dispute") => {
    if (!program || !publicKey || !config || !campaignAddress || !campaign)
      return;
    await execute(
      decision === "accept"
        ? "Accepting submission and paying creator"
        : "Opening human dispute",
      async () => {
        const creator = campaign.creator;
        const creatorTokens = await ensureAta(config.mint, creator);
        if (decision === "accept") {
          const address = new PublicKey(campaignAddress);
          const vault = getAssociatedTokenAddressSync(
            config.mint,
            address,
            true,
          );
          return program.methods
            .acceptSubmission()
            .accountsStrict({
              startup: publicKey,
              campaign: address,
              vault,
              creator,
              creatorTokens,
              mint: config.mint,
              tokenProgram: TOKEN_PROGRAM_ID,
            })
            .rpc();
        }
        const reasonHash = await hashText(
          decisionReason.trim() || "Dispute opened without a public reason.",
        );
        return program.methods
          .disputeSubmission(reasonHash)
          .accountsStrict({
            startup: publicKey,
            campaign: new PublicKey(campaignAddress),
          })
          .rpc();
      },
    );
  };

  const resolve = async (outcome: "releaseToCreator" | "refundToStartup") => {
    if (!program || !publicKey || !config || !campaignAddress || !campaign)
      return;
    await execute("Resolving dispute", async () => {
      const creatorTokens = await ensureAta(config.mint, campaign.creator);
      const startupTokens = await ensureAta(config.mint, campaign.startup);
      const address = new PublicKey(campaignAddress);
      const vault = getAssociatedTokenAddressSync(config.mint, address, true);
      const hash = await hashText(
        decisionReason.trim() || "Human resolver decision.",
      );
      return program.methods
        .resolveDispute({ [outcome]: {} }, hash)
        .accountsStrict({
          resolver: publicKey,
          config: growthConfigPda(),
          campaign: address,
          vault,
          creator: campaign.creator,
          creatorTokens,
          startup: campaign.startup,
          startupTokens,
          mint: config.mint,
          tokenProgram: TOKEN_PROGRAM_ID,
        })
        .rpc();
    });
  };

  const escalateUnreviewed = async () => {
    if (!program || !publicKey || !campaignAddress) return;
    await execute("Escalating unreviewed submission", () => program.methods
      .escalateUnreviewed()
      .accountsStrict({ party: publicKey, config: growthConfigPda(), campaign: new PublicKey(campaignAddress) })
      .rpc());
  };

  const resolveFallback = async () => {
    if (!program || !publicKey || !config || !campaignAddress || !campaign) return;
    await execute("Executing disclosed 50/50 dispute fallback", async () => {
      const creatorTokens = await ensureAta(config.mint, campaign.creator);
      const startupTokens = await ensureAta(config.mint, campaign.startup);
      const address = new PublicKey(campaignAddress);
      const vault = getAssociatedTokenAddressSync(config.mint, address, true);
      return program.methods.resolveDisputeFallback().accountsStrict({
        caller: publicKey, campaign: address, vault, creator: campaign.creator,
        creatorTokens, startup: campaign.startup, startupTokens, mint: config.mint,
        tokenProgram: TOKEN_PROGRAM_ID,
      }).rpc();
    });
  };

  const refundExpired = async () => {
    if (!program || !publicKey || !config || !campaignAddress || !campaign) return;
    await execute("Refunding expired campaign", async () => {
      const startupTokens = await ensureAta(config.mint, campaign.startup);
      const address = new PublicKey(campaignAddress);
      const vault = getAssociatedTokenAddressSync(config.mint, address, true);
      return program.methods.refundExpired().accountsStrict({
        caller: publicKey, campaign: address, vault, startup: campaign.startup,
        startupTokens, mint: config.mint, tokenProgram: TOKEN_PROGRAM_ID,
      }).rpc();
    });
  };

  const cancelUnfunded = async () => {
    if (!program || !publicKey || !campaignAddress) return;
    await execute("Cancelling unfunded campaign", () => program.methods.cancelUnfunded()
      .accountsStrict({ startup: publicKey, campaign: new PublicKey(campaignAddress) })
      .rpc());
  };

  const recoverSurplus = async () => {
    if (!program || !publicKey || !config || !campaignAddress || !campaign) return;
    await execute("Recovering unsolicited vault surplus", async () => {
      const startupTokens = await ensureAta(config.mint, campaign.startup);
      const address = new PublicKey(campaignAddress);
      const vault = getAssociatedTokenAddressSync(config.mint, address, true);
      return program.methods.recoverUnsolicited().accountsStrict({
        startup: publicKey, campaign: address, vault, startupWallet: campaign.startup,
        startupTokens, mint: config.mint, tokenProgram: TOKEN_PROGRAM_ID,
      }).rpc();
    });
  };

  const loadCampaign = async (addressValue = campaignAddress) => {
    if (!program) return;
    try {
      const address = new PublicKey(addressValue.trim());
      const found = (await program.account.campaign.fetchNullable(
        address,
      )) as Campaign | null;
      if (!found)
        throw new Error(
          "No Growth campaign account exists at that address on this cluster.",
        );
      setCampaign(found);
      setCampaignAddress(address.toBase58());
      const vault = await getAccount(connection, found.vault).catch(() => null);
      setVaultBalance(vault?.amount ?? null);
      setError("");
      setStatus("Campaign loaded from the Growth program.");
    } catch (cause) {
      setCampaign(null);
      setError(
        cause instanceof Error ? cause.message : "Could not load campaign.",
      );
    }
  };

  const chooseCampaign = (item: DiscoveryCampaign) => {
    setCampaignDraftId(item.id);
    setCampaignAddress(item.campaignPda);
    setTitle(item.title);
    setTerms(item.publicTerms);
    setPublicSummary(item.publicSummary);
    setBudget(formatAmount(BigInt(item.budgetBaseUnits)));
    setDeadlineDays(
      String(
        Math.max(
          1,
          Math.ceil((Number(item.deadline) - Date.now() / 1000) / 86_400),
        ),
      ),
    );
    setReviewHours(String(Number(item.reviewSeconds) / 3600));
    setVisibility("public");
    if (program) void loadCampaign(item.campaignPda);
    document.getElementById("campaign")?.scrollIntoView({ behavior: "smooth" });
  };

  const connectedToStartup = Boolean(
    publicKey && campaign?.startup.equals(publicKey),
  );
  const connectedToCreator = Boolean(
    publicKey && campaign?.creator.equals(publicKey),
  );
  const connectedToResolver = Boolean(
    publicKey && config?.resolver.equals(publicKey),
  );
  const remaining = campaign
    ? BigInt(campaign.funded.toString()) -
      BigInt(campaign.released.toString()) -
      BigInt(campaign.refunded.toString())
    : 0n;
  const campaignState = campaign ? Object.keys(campaign.state)[0] ?? "" : "";
  const reviewDeadline = campaign
    ? Number(campaign.submittedAt.toString()) + Number(campaign.reviewSeconds.toString())
    : 0;
  const disputeFallbackAt = campaign
    ? Number(campaign.decisionAt.toString()) + 7 * 24 * 60 * 60
    : 0;

  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <a href="/" className={styles.brand} aria-label="VouchVault home">
          <span className={styles.brandMark}>V</span> VouchVault{" "}
          <span className={styles.brandDivider}>/</span> Growth
        </a>
        <nav className={styles.nav} aria-label="Product navigation">
          <a href="/tokenomics">Tokenomics Verifier</a>
          <a href="#workflow">How Growth works</a>
          <a href="#report">Campaign report</a>
        </nav>
        <WalletMultiButton className={styles.walletButton} />
      </header>

      {connected && (
        <section className={styles.connectBanner} aria-live="polite">
          <div>
            <b>
              {authenticatedWallet === publicKey?.toBase58()
                ? "Private workspace session active"
                : "Verify wallet ownership for private workspace"}
            </b>
            <span>{authStatus}</span>
          </div>
          {authenticatedWallet === publicKey?.toBase58() ? (
            <button
              className={styles.outlineButton}
              disabled={authBusy}
              onClick={() => void signOutOfGrowth()}
            >
              Sign out
            </button>
          ) : (
            <button
              className={styles.outlineButton}
              disabled={authBusy || !signMessage}
              onClick={() => void signInToGrowth()}
            >
              {authBusy ? "Signing in…" : "Sign in with wallet"}
            </button>
          )}
        </section>
      )}

      <section className={styles.hero}>
        <div>
          <div className={styles.eyebrow}>
            <span className={styles.pulse} /> SOLANA {CLUSTER.toUpperCase()} ·
            SEPARATE PROGRAM
          </div>
          <h1>
            Fund growth.
            <br />
            <span>Verify campaigns.</span>
            <br />
            Prove where the money went.
          </h1>
          <p>
            Agree on campaign terms, place a test budget in program-controlled
            escrow, and keep the evidence, human decision and token movement
            inspectable in one place.
          </p>
          <div className={styles.heroActions}>
            <a href="#campaign" className={styles.primaryLink}>
              Open campaign workspace <span aria-hidden="true">↘</span>
            </a>
            <a href="/tokenomics" className={styles.secondaryLink}>
              Open Tokenomics Verifier
            </a>
          </div>
        </div>
        <aside className={styles.heroCard}>
          <div className={styles.cardLabel}>WHAT THE CHAIN RECORDS</div>
          <div className={styles.chainSteps}>
            <span>
              01 <b>Terms</b>
            </span>
            <i>→</i>
            <span>
              02 <b>Funding</b>
            </span>
            <i>→</i>
            <span>
              03 <b>Decision</b>
            </span>
            <i>→</i>
            <span>
              04 <b>Settlement</b>
            </span>
          </div>
          <p>
            Solana enforces custody and authorization. Evidence about public
            content remains an off-chain claim for people to review.
          </p>
          <div className={styles.cardFoot}>
            <span>vUSDC · DEVNET TEST TOKEN</span>
            <span>NO REAL-WORLD VALUE</span>
          </div>
        </aside>
      </section>

      <section className={styles.statusBar} aria-live="polite">
        <div>
          <span className={growthDeployed ? styles.dotOk : styles.dotWarn} />{" "}
          <strong>
            {growthDeployed
              ? config
                ? "Growth initialized"
                : "Growth program deployed"
              : "Growth not deployed"}
          </strong>
          <span>{status}</span>
        </div>
        <button
          onClick={() => void refresh()}
          disabled={busy}
          className={styles.textButton}
        >
          Refresh chain state
        </button>
      </section>
      {error && (
        <div className={styles.error} role="alert">
          {error}
        </div>
      )}

      <section className={styles.workspace} id="campaign-discovery">
        <div className={styles.sectionHeading}>
          <div>
            <div className={styles.eyebrow}>PUBLIC CAMPAIGN DISCOVERY</div>
            <h2>Terms first. Availability from Solana.</h2>
            <p>
              Only published metadata whose campaign account is open on Devnet
              appears here. The campaign brief stays private to its startup
              wallet.
            </p>
          </div>
          <button
            className={styles.textButton}
            onClick={() => window.location.reload()}
          >
            Refresh campaigns
          </button>
        </div>
        {discoveryError && (
          <div className={styles.error} role="status">
            {discoveryError}
          </div>
        )}
        {discoveryCampaigns.length ? (
          <div className={styles.discoveryGrid}>
            {discoveryCampaigns.map((item) => (
              <article className={styles.discoveryCard} key={item.id}>
                <div className={styles.eyebrow}>
                  OPEN · DEVNET · vUSDC TEST TOKEN
                </div>
                <h3>{item.title}</h3>
                <p>{item.publicSummary || item.publicTerms}</p>
                <dl>
                  <div>
                    <dt>Budget</dt>
                    <dd>{formatAmount(BigInt(item.budgetBaseUnits))} vUSDC</dd>
                  </div>
                  <div>
                    <dt>Review window</dt>
                    <dd>{Number(item.reviewSeconds) / 3600} hours</dd>
                  </div>
                  <div>
                    <dt>Startup wallet</dt>
                    <dd className={styles.mono}>{short(item.startupWallet)}</dd>
                  </div>
                </dl>
                <button
                  className={styles.outlineButton}
                  onClick={() => chooseCampaign(item)}
                >
                  Review terms and propose
                </button>
              </article>
            ))}
          </div>
        ) : (
          <div className={styles.emptyReport}>
            <b>No public campaigns available</b>
            <span>
              Public listings appear when their database metadata matches an
              open Growth campaign account on Devnet.
            </span>
          </div>
        )}
        {draftCampaigns.length > 0 && (
          <div className={styles.helper}>
            <b>Your saved campaign drafts</b>
            {draftCampaigns.map((row) => (
              <div key={String(row.id)}>
                {String(row.title ?? "Untitled draft")} ·{" "}
                {String(row.on_chain_status ?? "draft")} ·{" "}
                {row.campaign_pda
                  ? short(String(row.campaign_pda))
                  : "not linked to chain"}
              </div>
            ))}
          </div>
        )}
        {campaignDraftId && campaignAddress && (
          <button
            className={styles.outlineButton}
            disabled={busy}
            onClick={() => void reconcileCampaignMetadata()}
          >
            Reconcile metadata for this campaign
          </button>
        )}
      </section>

      <section id="campaign" className={styles.workspace}>
        <div className={styles.sectionHeading}>
          <div>
            <div className={styles.eyebrow}>CAMPAIGN WORKSPACE</div>
            <h2>One campaign, one verifiable record</h2>
            <p>
              Connect a Devnet wallet to use program transactions. The Growth
              program and approved test mint must be initialized first.
            </p>
          </div>
          <div className={styles.networkPill}>◉ {CLUSTER.toUpperCase()}</div>
        </div>

        {!connected && (
          <div className={styles.connectBanner}>
            <div>
              <b>Connect a Solana wallet to continue</b>
              <span>
                Use a wallet configured for Devnet. No transaction is sent by
                connecting.
              </span>
            </div>
            <WalletMultiButton className={styles.walletButton} />{" "}
          </div>
        )}
        {connected && (
          <div className={styles.accountStrip}>
            <div>
              <span className={styles.cardLabel}>CONNECTED WALLET</span>
              <b className={styles.mono}>{publicKey?.toBase58()}</b>
            </div>
            <div>
              <span className={styles.cardLabel}>vUSDC BALANCE</span>
              <b>
                {tokenBalance === null
                  ? "—"
                  : `${formatAmount(tokenBalance)} vUSDC`}
              </b>
              <small>DEVNET TEST TOKEN</small>
            </div>
            <div>
              <span className={styles.cardLabel}>PROGRAM</span>
              <a
                className={styles.mono}
                href={EXPLORER(GROWTH_PROGRAM_ID.toBase58())}
                target="_blank"
                rel="noreferrer"
              >
                {short(GROWTH_PROGRAM_ID.toBase58())} ↗
              </a>
            </div>
          </div>
        )}

        {connected && config && (
          <div className={styles.assetNotice}>
            <b>DEVNET TEST TOKEN · vUSDC</b>
            <span>
              Mint {config.mint.toBase58()} · six decimals · no USD value. Check
              the mint in your wallet before signing. Only this standard SPL
              Token mint is allowed by Growth.
            </span>
          </div>
        )}
        {connected && !config && (
          <div className={styles.blockedNotice}>
            <b>
              Growth is not ready for campaign transactions on this cluster.
            </b>
            <span>
              The Growth GlobalConfig and approved vUSDC mint are not
              initialized. This page disables campaign writes until on-chain
              configuration exists.
            </span>
          </div>
        )}

        <div className={styles.columns}>
          <article className={styles.panel}>
            <div className={styles.panelHead}>
              <span className={styles.step}>01</span>
              <div>
                <h3>Startup</h3>
                <p>
                  Create a wallet-bound profile, then commit fixed terms and
                  budget.
                </p>
              </div>
            </div>
            {connected && (
              <>
                <label>
                  Startup public profile name{" "}
                  <input
                    value={startupDisplayName}
                    onChange={(event) => setStartupDisplayName(event.target.value)}
                    maxLength={120}
                    placeholder="Your organization name"
                  />
                </label>
                <div className={styles.profileRow}>
                  <span>
                    {startupProfileReady
                      ? "Wallet profile exists"
                      : "No startup profile found"}
                  </span>
                  <button
                    className={styles.outlineButton}
                    disabled={busy || startupProfileRecordReady || !config || !authenticatedWallet}
                    onClick={() => runSafely(() => createProfile("startup"))}
                  >
                    {startupProfileRecordReady ? "Profile saved" : startupProfileReady ? "Save existing profile" : "Create profile"}
                  </button>
                </div>
              </>
            )}
            <label>
              Campaign ID{" "}
              <input
                inputMode="numeric"
                value={campaignId}
                onChange={(event) =>
                  setCampaignId(event.target.value.replace(/\D/g, ""))
                }
              />
            </label>
            <label>
              Campaign title{" "}
              <input
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                maxLength={90}
                placeholder="Developer tool launch guide"
              />
            </label>
            <label>
              Terms and acceptance checklist{" "}
              <textarea
                value={terms}
                onChange={(event) => setTerms(event.target.value)}
                rows={5}
                placeholder="Describe the channel, required deliverable, deadline, review window, disclosure language and evidence requirements."
              />
            </label>
            <label>
              Public campaign summary
              <textarea
                value={publicSummary}
                onChange={(event) => setPublicSummary(event.target.value)}
                rows={2}
                maxLength={5000}
                placeholder="A concise description shown during public campaign discovery."
              />
            </label>
            <label>
              Private startup brief
              <textarea
                value={privateBrief}
                onChange={(event) => setPrivateBrief(event.target.value)}
                rows={3}
                maxLength={12000}
                placeholder="Internal context visible only to this startup wallet."
              />
            </label>
            <label>
              Campaign visibility
              <select
                value={visibility}
                onChange={(event) =>
                  setVisibility(event.target.value as "private" | "public")
                }
              >
                <option value="public">
                  Public discovery after the campaign opens
                </option>
                <option value="private">Private startup draft</option>
              </select>
            </label>
            <div className={styles.formGrid}>
              <label>
                Fixed test budget{" "}
                <input
                  inputMode="decimal"
                  value={budget}
                  onChange={(event) => setBudget(event.target.value)}
                  placeholder="100.00"
                />
                <small>vUSDC · DEVNET TEST TOKEN</small>
              </label>
              <label>
                Submission deadline (days){" "}
                <input
                  inputMode="numeric"
                  value={deadlineDays}
                  onChange={(event) => setDeadlineDays(event.target.value)}
                />
              </label>
            </div>
            <label>
              Review window (hours){" "}
              <input
                inputMode="numeric"
                value={reviewHours}
                onChange={(event) => setReviewHours(event.target.value)}
              />
            </label>
            <button
              className={styles.primaryButton}
              disabled={
                !connected ||
                !config ||
                busy ||
                !startupProfileReady ||
                authenticatedWallet !== publicKey?.toBase58()
              }
              onClick={() => runSafely(() => createCampaign())}
            >
              Create and open campaign <span>→</span>
            </button>
            <div className={styles.helper}>
              Terms are hashed into the campaign account. Store the full brief
              privately; personal data and full brief text are not written
              on-chain.
            </div>
          </article>

          <article className={styles.panel}>
            <div className={styles.panelHead}>
              <span className={styles.step}>02</span>
              <div>
                <h3>Creator and funding</h3>
                <p>
                  Creator proposes against visible terms. The selected creator
                  accepts the fixed policy before startup can fund.
                </p>
              </div>
            </div>
            {connected && (
              <>
                <label>
                  Creator public profile name{" "}
                  <input
                    value={creatorDisplayName}
                    onChange={(event) => setCreatorDisplayName(event.target.value)}
                    maxLength={120}
                    placeholder="Your creator name"
                  />
                </label>
                <div className={styles.profileRow}>
                  <span>
                    {creatorProfileReady
                      ? "Wallet profile exists"
                      : "No creator profile found"}
                  </span>
                  <button
                    className={styles.outlineButton}
                    disabled={busy || creatorProfileRecordReady || !config || !authenticatedWallet}
                    onClick={() => runSafely(() => createProfile("creator"))}
                  >
                    {creatorProfileRecordReady ? "Profile saved" : creatorProfileReady ? "Save existing profile" : "Create profile"}
                  </button>
                </div>
              </>
            )}
            <label>
              Campaign account{" "}
              <div className={styles.inlineInput}>
                <input
                  value={campaignAddress}
                  onChange={(event) => setCampaignAddress(event.target.value)}
                  placeholder="Paste campaign address or create above"
                />
                <button
                  className={styles.outlineButton}
                  disabled={!program || busy}
                  onClick={() => void loadCampaign()}
                >
                  Load
                </button>
              </div>
            </label>
            <label>
              Creator wallet (startup selection){" "}
              <input
                value={creatorWallet}
                onChange={(event) => setCreatorWallet(event.target.value)}
                placeholder="Creator wallet public key"
              />
            </label>
            {connectedToStartup && campaignApplications.length > 0 && (
              <div className={styles.helper}>
                <b>Creator applications</b>
                {campaignApplications.map((application) => (
                  <div key={application.creator_wallet}>
                    <span className={styles.mono}>{short(application.creator_wallet)}</span>
                    {" · "}{application.application_state}{" · "}
                    {application.application_content}
                    {application.application_state === "pending" && (
                      <div className={styles.actionStack}>
                        <button
                          className={styles.outlineButton}
                          disabled={busy}
                          onClick={() => {
                            setCreatorWallet(application.creator_wallet);
                            runSafely(() => reviewCreatorApplication(application.creator_wallet, "approved"));
                          }}
                        >
                          Approve application
                        </button>
                        <button
                          className={styles.textButton}
                          disabled={busy}
                          onClick={() => runSafely(() => reviewCreatorApplication(application.creator_wallet, "rejected"))}
                        >
                          Reject application
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
            <label>
              Proposal summary (hash only)
              <textarea
                value={proposalNote}
                onChange={(event) => setProposalNote(event.target.value)}
                rows={3}
                placeholder="Describe the proposed content and delivery plan."
              />
            </label>
            {publicKey && !connectedToStartup && (
              <>
                <label>
                  Creator application{" "}
                  <textarea
                    value={applicationContent}
                    onChange={(event) => setApplicationContent(event.target.value)}
                    rows={3}
                    maxLength={8000}
                    placeholder="Explain how you would deliver the campaign requirements."
                  />
                </label>
                <div className={styles.profileRow}>
                  <span>
                    {creatorApplication?.application_state
                      ? `Application ${creatorApplication.application_state}`
                      : "No application saved for this campaign"}
                  </span>
                  <button
                    className={styles.outlineButton}
                    disabled={!creatorProfileReady || !authenticatedWallet || busy || Boolean(creatorApplication)}
                    onClick={() => runSafely(() => applyToCampaign())}
                  >
                    {creatorApplication ? "Application saved" : "Apply to campaign"}
                  </button>
                </div>
              </>
            )}
            {campaign && config && (
              <div className={styles.helper}>
                <b>On-chain terms to review</b>
                <br />
                Budget: {formatAmount(campaign.budget)} vUSDC · DEVNET TEST
                TOKEN
                <br />
                Deadline:{" "}
                {new Date(
                  Number(campaign.deadline.toString()) * 1000,
                ).toLocaleString()}
                <br />
                Review period:{" "}
                {Number(campaign.reviewSeconds.toString()) / 3600} hours ·
                Resolver: {config.resolver.toBase58()}
                <br />
                Terms SHA-256:{" "}
                <span className={styles.mono}>
                  {Buffer.from(campaign.termsHash).toString("hex")}
                </span>
                <br />
                Settlement policy v1 SHA-256:{" "}
                <span className={styles.mono}>
                  {Buffer.from(campaign.settlementPolicyHash).toString("hex")}
                </span>
              </div>
            )}
            <div className={styles.actionStack}>
              <button
                className={styles.outlineButton}
                disabled={
                  !config || !creatorProfileReady || busy || !campaignAddress || creatorApplication?.application_state !== "approved"
                }
                onClick={() => runSafely(() => submitProposal())}
              >
                Submit proposal hash as creator
              </button>
              <button
                className={styles.outlineButton}
                disabled={
                  !config ||
                  !campaign ||
                  !connectedToStartup ||
                  busy ||
                  !creatorWallet
                }
                onClick={() => runSafely(() => selectCreator())}
              >
                Select creator proposal
              </button>
              <button
                className={styles.outlineButton}
                disabled={
                  !campaign ||
                  !publicKey ||
                  !campaign.creator.equals(publicKey) ||
                  campaign.creatorAccepted ||
                  busy ||
                  !title.trim() ||
                  !terms.trim()
                }
                onClick={() => runSafely(() => acceptCampaignTerms())}
              >
                {campaign?.creatorAccepted
                  ? "Settlement terms accepted"
                  : "Creator: accept campaign terms"}
              </button>
              <button
                className={styles.primaryButton}
                disabled={
                  !config ||
                  !campaign ||
                  !connectedToStartup ||
                  busy ||
                  !tokenBalance ||
                  !campaign.creatorAccepted
                }
                onClick={() => runSafely(() => fundCampaign())}
              >
                Fund{" "}
                {campaign
                  ? `${formatAmount(campaign.budget)} vUSDC`
                  : "campaign"}{" "}
                <span>→</span>
              </button>
            </div>
            <div className={styles.helper}>
              Before signing acceptance, get the full campaign terms from the
              startup and enter the exact title and terms above. This screen
              checks their hash against the immutable on-chain hash. The
              selected creator signs the terms hash and policy hash. Policy v1:
              the startup may accept or dispute within the stated review window;
              the configured resolver may release or refund; exactly seven days
              after dispute escalation, if the resolver has not acted, anyone
              may trigger a 50/50 split, with any odd base unit returned to the
              startup. This fallback can underpay a creator who completed most
              of the work; V1 uses it only as a bounded Devnet resolution path.
              Funding moves the fixed budget into the campaign vault.
            </div>
          </article>

          <article className={styles.panel}>
            <div className={styles.panelHead}>
              <span className={styles.step}>03</span>
              <div>
                <h3>Evidence and decision</h3>
                <p>
                  Creator submits evidence hashes. The startup reviews; disputes
                  go to the configured resolver.
                </p>
              </div>
            </div>
            <label>
              Public content URL{" "}
              <input
                type="url"
                value={evidenceUrl}
                onChange={(event) => setEvidenceUrl(event.target.value)}
                placeholder="https://example.org/campaign-content"
              />
            </label>
            <p className={styles.helper}>
              The server fetches public HTTPS content through a bounded,
              DNS-validated retrieval path and commits the retrieved content
              hash. Reachability does not prove authorship or truth.
            </p>
            <label>
              Decision reason or proposal note (hashed on-chain){" "}
              <textarea
                value={decisionReason}
                onChange={(event) => setDecisionReason(event.target.value)}
                rows={3}
                placeholder="Private text is not stored; only its hash is committed."
              />
            </label>
            <div className={styles.actionStack}>
              <button
                className={styles.outlineButton}
                disabled={!campaign || !connectedToCreator || busy}
                onClick={() => runSafely(() => submitEvidence())}
              >
                Submit evidence as creator
              </button>
              <button
                className={styles.primaryButton}
                disabled={!campaign || !connectedToStartup || busy}
                onClick={() => runSafely(() => review("accept"))}
              >
                Accept and pay creator <span>→</span>
              </button>
              <button
                className={styles.outlineButton}
                disabled={!campaign || !connectedToStartup || busy}
                onClick={() => runSafely(() => review("dispute"))}
              >
                Open dispute
              </button>
            </div>
            {connectedToResolver && (
              <div className={styles.resolverBox}>
                <b>Resolver controls · wallet is configured as resolver</b>
                <div>
                  <button
                    className={styles.outlineButton}
                    disabled={!campaign || busy}
                    onClick={() => runSafely(() => resolve("releaseToCreator"))}
                  >
                    Resolve: release
                  </button>
                  <button
                    className={styles.outlineButton}
                    disabled={!campaign || busy}
                    onClick={() => runSafely(() => resolve("refundToStartup"))}
                  >
                    Resolve: refund
                  </button>
                </div>
              </div>
            )}
            {campaign && (
              <div className={styles.resolverBox}>
                <b>Recovery and time-bound actions</b>
                {(connectedToStartup || connectedToCreator) && campaignState === "submitted" && currentTime > reviewDeadline && (
                  <button className={styles.outlineButton} disabled={busy} onClick={() => runSafely(() => escalateUnreviewed())}>
                    Escalate unreviewed submission
                  </button>
                )}
                {campaignState === "disputed" && (
                  <div>
                    <span className={styles.helper}>
                      Fallback available {new Date(disputeFallbackAt * 1000).toLocaleString()} (seven days after dispute/escalation).
                    </span>
                    <button className={styles.outlineButton} disabled={busy || currentTime < disputeFallbackAt} onClick={() => runSafely(() => resolveFallback())}>
                      Execute 50/50 dispute fallback
                    </button>
                  </div>
                )}
                {campaignState === "funded" && currentTime > Number(campaign.deadline.toString()) && (
                  <button className={styles.outlineButton} disabled={busy} onClick={() => runSafely(() => refundExpired())}>
                    Refund after campaign deadline
                  </button>
                )}
                {connectedToStartup && (campaignState === "open" || campaignState === "selected") && (
                  <button className={styles.outlineButton} disabled={busy} onClick={() => runSafely(() => cancelUnfunded())}>
                    Cancel unfunded campaign
                  </button>
                )}
                {connectedToStartup && ["paid", "refunded", "resolvedPaid", "resolvedRefund", "resolvedSplit", "cancelled"].includes(campaignState) && !campaign.surplusRecovered && (
                  <button className={styles.outlineButton} disabled={busy} onClick={() => runSafely(() => recoverSurplus())}>
                    Recover unsolicited vault surplus
                  </button>
                )}
              </div>
            )}
            <div className={styles.helper}>
              <b>Saved evidence</b>
              {evidenceRecords.length ? (
                evidenceRecords.map((item) => (
                  <div key={item.id}>
                    <a href={item.canonical_url} target="_blank" rel="noreferrer">
                      {item.canonical_url}
                    </a>
                    {" · "}{item.verification_status}{" · "}
                    {item.retrieved_at ?? item.retrieval_error ?? "not retrieved"}
                  </div>
                ))
              ) : (
                <div>No evidence submissions are saved for this campaign.</div>
              )}
              A successful fetch means only that the page was reachable at that
              time. It does not establish authorship or truth.
            </div>
            <button
              className={styles.outlineButton}
              disabled={
                aiReviewBusy ||
                !publicKey ||
                (!connectedToStartup && !connectedToCreator) ||
                !evidenceRecords.some((item) => item.retrieved_at && item.content_hash)
              }
              onClick={() => runSafely(() => requestAiEvidenceReview())}
            >
              {aiReviewBusy ? "Preparing AI explanation…" : "Request optional AI explanation"}
            </button>
            {evidenceRecords.find((item) => item.ai_review)?.ai_review && (
              <div className={styles.helper}>
                <b>AI explanation · not a decision</b>
                <pre>{JSON.stringify(evidenceRecords.find((item) => item.ai_review)?.ai_review, null, 2)}</pre>
                AI output cannot approve or reject creators, resolve disputes, or
                move funds. Human wallet decisions remain authoritative.
              </div>
            )}
          </article>
        </div>
      </section>

      <section id="report" className={styles.reportSection}>
        <div className={styles.sectionHeading}>
          <div>
            <div className={styles.eyebrow}>CAMPAIGN REPORT</div>
            <h2>Inspect the money and evidence record</h2>
          </div>
          <button
            className={styles.outlineButton}
            disabled={!campaign || busy}
            onClick={() => void loadCampaign()}
          >
            Refresh campaign
          </button>
        </div>
        {campaign ? (
          <div className={styles.reportCard}>
            <div className={styles.reportTop}>
              <div>
                <span className={styles.cardLabel}>CAMPAIGN PDA</span>
                <a
                  className={styles.mono}
                  href={EXPLORER(campaignAddress)}
                  target="_blank"
                  rel="noreferrer"
                >
                  {campaignAddress} ↗
                </a>
              </div>
              <span className={styles.stateBadge}>
                {stateName(campaign.state)}
              </span>
            </div>
            <div className={styles.moneyGrid}>
              <div>
                <small>TEST BUDGET</small>
                <b>{formatAmount(campaign.budget)} vUSDC</b>
              </div>
              <div>
                <small>FUNDED</small>
                <b>{formatAmount(campaign.funded)} vUSDC</b>
              </div>
              <div>
                <small>PAID TO CREATOR</small>
                <b>{formatAmount(campaign.released)} vUSDC</b>
              </div>
              <div>
                <small>REFUNDED</small>
                <b>{formatAmount(campaign.refunded)} vUSDC</b>
              </div>
              <div>
                <small>VAULT TOKEN BALANCE (RPC)</small>
                <b>
                  {vaultBalance === null
                    ? "unavailable"
                    : `${formatAmount(vaultBalance)} vUSDC`}
                </b>
              </div>
              <div>
                <small>REMAINING ESCROW</small>
                <b>{formatAmount(remaining)} vUSDC</b>
              </div>
            </div>
            <div className={styles.reportDetails}>
              <div>
                <small>Startup</small>
                <span className={styles.mono}>
                  {campaign.startup.toBase58()}
                </span>
              </div>
              <div>
                <small>Selected creator</small>
                <span className={styles.mono}>
                  {campaign.creator.toBase58()}
                </span>
              </div>
              <div>
                <small>Approved mint</small>
                <span className={styles.mono}>
                  {campaign.mint.toBase58()} · 6 decimals · test asset
                </span>
              </div>
              <div>
                <small>Campaign vault</small>
                <span className={styles.mono}>{campaign.vault.toBase58()}</span>
              </div>
              <div>
                <small>Terms hash</small>
                <span className={styles.mono}>
                  {Buffer.from(campaign.termsHash).toString("hex")}
                </span>
              </div>
              <div>
                <small>Evidence URL hash</small>
                <span className={styles.mono}>
                  {Buffer.from(campaign.evidenceUrlHash).toString("hex")}
                </span>
              </div>
              <div>
                <small>Evidence content hash</small>
                <span className={styles.mono}>
                  {Buffer.from(campaign.evidenceContentHash).toString("hex")}
                </span>
              </div>
              <div>
                <small>Dispute reason hash</small>
                <span className={styles.mono}>
                  {Buffer.from(campaign.disputeReasonHash).toString("hex")}
                </span>
              </div>
              <div>
                <small>Decision/reason hash</small>
                <span className={styles.mono}>
                  {Buffer.from(campaign.decisionHash).toString("hex")}
                </span>
              </div>
            </div>
            <div className={styles.provenance}>
              <b>Evidence status</b>
              <span>
                Hashes and timestamps are on-chain facts. URL reachability,
                content authorship, social identity, analytics and campaign
                performance are not verified by this program.
              </span>
            </div>
          </div>
        ) : (
          <div className={styles.emptyReport}>
            <span className={styles.emptyMark}>↗</span>
            <b>No campaign loaded</b>
            <span>
              Create a campaign when Growth is initialized, or paste a campaign
              PDA above to inspect its on-chain state.
            </span>
          </div>
        )}
        {lastSignature && (
          <div className={styles.signature}>
            <span>Latest confirmed transaction</span>
            <a
              className={styles.mono}
              href={EXPLORER(lastSignature, "tx")}
              target="_blank"
              rel="noreferrer"
            >
              {lastSignature} ↗
            </a>
          </div>
        )}
        {campaign && (
          <div className={styles.reportDetails} aria-live="polite">
            <h3>Persisted transaction history</h3>
            {campaignReports.length ? campaignReports.map((report) => (
              <article className={styles.provenance} key={report.id}>
                <b>{String(report.on_chain_state_snapshot.state ?? "Campaign update")} · {new Date(report.generated_at).toLocaleString()}</b>
                <span>Funded {formatAmount(String(report.settlement_refund_information.fundedBaseUnits ?? "0"))} · paid {formatAmount(String(report.settlement_refund_information.releasedBaseUnits ?? "0"))} · refunded {formatAmount(String(report.settlement_refund_information.refundedBaseUnits ?? "0"))} vUSDC</span>
                {report.transaction_signatures.map((signature) => (
                  <a className={styles.mono} href={EXPLORER(signature, "tx")} target="_blank" rel="noreferrer" key={signature}>{signature} ↗</a>
                ))}
              </article>
            )) : <p className={styles.helper}>Sign in with a campaign participant wallet to load persisted report history.</p>}
          </div>
        )}
      </section>

      <section id="workflow" className={styles.explain}>
        <div>
          <div className={styles.eyebrow}>CLEAR ABOUT WHAT IS PROVEN</div>
          <h2>
            Solana records custody.
            <br />
            People review the work.
          </h2>
        </div>
        <div className={styles.explainList}>
          <p>
            <b>On-chain fact</b>
            <span>
              Campaign accounts, approved mint, vault balance, deadlines, state
              changes and settlement transfers read from the named cluster.
            </span>
          </p>
          <p>
            <b>User-submitted claim</b>
            <span>
              A public URL, content hash or proposal comes from the participant
              who submitted it. A hash proves byte equality, not authorship or
              truth.
            </span>
          </p>
          <p>
            <b>Human decision</b>
            <span>
              Startup acceptance or resolver outcome is signed by an authorized
              wallet. AI does not approve, dispute or release campaign funds.
            </span>
          </p>
          <p>
            <b>Trust fallback</b>
            <span>
              If a resolver does not act within seven days of a dispute, anyone
              may execute the fixed 50/50 fallback. Odd base units go to the
              startup.
            </span>
          </p>
        </div>
      </section>

      <footer className={styles.footer}>
        <a href="/tokenomics">← VouchVault Tokenomics Verifier</a>
        <span>
          VouchVault Growth · Devnet-only · vUSDC is not USDC and has no
          real-world value.
        </span>
        <a
          href={EXPLORER(GROWTH_PROGRAM_ID.toBase58())}
          target="_blank"
          rel="noreferrer"
        >
          Growth program ↗
        </a>
      </footer>
    </main>
  );
}
