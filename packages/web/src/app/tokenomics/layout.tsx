import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Tokenomics Verifier | VouchVault",
  description: "Compare startup tokenomics claims with Solana evidence.",
  alternates: { canonical: "/tokenomics" },
};

export default function TokenomicsLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return children;
}
