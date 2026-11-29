"use client";

import { useEffect, useState } from "react";
import { WalletMultiButton } from "@solana/wallet-adapter-react-ui";
import { CLUSTER } from "@/lib/config";
import { shorten } from "@/lib/format";
import { CopyButton } from "./CopyButton";
import { VouchVaultLogo } from "./Icons";
import Link from "next/link";
import { usePathname } from "next/navigation";

export function TopBar({
  connected,
  walletAddress,
}: {
  connected: boolean;
  walletAddress: string | null;
}) {
  const [mounted, setMounted] = useState(false);
  const pathname = usePathname();
  useEffect(() => {
    const id = requestAnimationFrame(() => setMounted(true));
    return () => cancelAnimationFrame(id);
  }, []);

  return (
    <header className="topbar">
      <div className="brand">
        <div className="brandmark">
          <VouchVaultLogo size={22} />
        </div>
        <div>
          VOUCHVAULT<small>VERIFIABLE STARTUP DISTRIBUTION</small>
        </div>
      </div>
      <div className="topright">
        <nav className="product-nav" aria-label="Products">
          <Link href="/" aria-current={pathname === "/" ? "page" : undefined}>Home</Link>
          <Link href="/tokenomics" aria-current={pathname.startsWith("/tokenomics") ? "page" : undefined}>Tokenomics Verifier</Link>
          <Link href="/growth" aria-current={pathname.startsWith("/growth") ? "page" : undefined}>Growth</Link>
        </nav>
        <span
          className={`network ${CLUSTER === "devnet" ? "devnet" : "localnet"}`}
        >
          <span className="pulse-dot live" aria-hidden="true" />
          {CLUSTER === "devnet" ? "Solana Devnet" : "Localnet mode"}
        </span>
        {connected && walletAddress && (
          <span className="balance-pill">
            <span className="mono">{shorten(walletAddress)}</span>
            <CopyButton value={walletAddress} label="Copy connected wallet" />
          </span>
        )}
        {mounted ? (
          <WalletMultiButton className="wallet" />
        ) : (
          <button type="button" className="wallet" disabled>
            Select Wallet
          </button>
        )}
      </div>
    </header>
  );
}
