import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "VouchVault Growth | Devnet Campaign Escrow",
  description: "Fund startup creator campaigns, inspect deliverables and trace settlement on Solana Devnet.",
  alternates: { canonical: "/growth" },
};

export default function GrowthLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return children;
}
