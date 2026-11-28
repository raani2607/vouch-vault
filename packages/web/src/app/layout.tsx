import type { Metadata, Viewport } from "next";
import "./globals.css";
import "@solana/wallet-adapter-react-ui/styles.css";
import { Providers } from "@/components/providers";

export const metadata: Metadata = {
  title: "VouchVault | Verifiable Growth Capital & Attention Treasuries",
  description:
    "VouchVault fixed-supply token lifecycle, vesting escrows, deterministic fee economics, and AI on-chain auditor on Solana.",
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
