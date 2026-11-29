import type { Metadata, Viewport } from "next";
import "./globals.css";
import "@solana/wallet-adapter-react-ui/styles.css";
import { Providers } from "@/components/providers";

export const metadata: Metadata = {
  metadataBase: new URL("https://vouch-vault-beta.vercel.app"),
  title: "VouchVault | Verifiable Startup Distribution",
  description:
    "Fund growth. Verify campaigns. Prove where the money went. VouchVault combines a Solana tokenomics verifier with separate Devnet campaign escrow.",
  alternates: { canonical: "/" },
};

export const viewport: Viewport = {
  themeColor: "#070b12",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
