import Link from "next/link";
import { VouchVaultLogo } from "@/components/Icons";

function PlatformMap() {
  return (
    <svg className="platform-map" viewBox="0 0 620 410" role="img" aria-labelledby="map-title map-desc">
      <title id="map-title">VouchVault verification and campaign flow</title>
      <desc id="map-desc">A startup connects to campaign escrow and creators. Solana records funding and settlement, while submitted evidence supports human review.</desc>
      <defs>
        <linearGradient id="route" x1="0" x2="1"><stop stopColor="#5eead4"/><stop offset="1" stopColor="#8b9cff"/></linearGradient>
      </defs>
      <path className="map-route" d="M112 105C214 105 200 205 306 205S403 105 510 105M112 305C214 305 200 205 306 205S403 305 510 305"/>
      <circle className="map-orbit" cx="310" cy="205" r="132"/>
      <g className="map-node" transform="translate(48 65)"><rect width="132" height="80" rx="18"/><text x="66" y="34">STARTUP</text><text className="map-sub" x="66" y="56">campaign terms</text></g>
      <g className="map-node map-center" transform="translate(244 164)"><rect width="132" height="82" rx="20"/><text x="66" y="34">SOLANA</text><text className="map-sub" x="66" y="57">escrow record</text></g>
      <g className="map-node" transform="translate(440 65)"><rect width="132" height="80" rx="18"/><text x="66" y="34">CREATOR</text><text className="map-sub" x="66" y="56">work submitted</text></g>
      <g className="map-node map-evidence" transform="translate(48 265)"><rect width="132" height="80" rx="18"/><text x="66" y="34">EVIDENCE</text><text className="map-sub" x="66" y="56">provenance shown</text></g>
      <g className="map-node map-evidence" transform="translate(440 265)"><rect width="132" height="80" rx="18"/><text x="66" y="34">REVIEW</text><text className="map-sub" x="66" y="56">human decision</text></g>
      <circle className="map-dot" cx="210" cy="105" r="4"/><circle className="map-dot" cx="410" cy="105" r="4"/><circle className="map-dot" cx="210" cy="305" r="4"/><circle className="map-dot" cx="410" cy="305" r="4"/>
    </svg>
  );
}

export default function Home() {
  return (
    <main className="home-shell">
      <header className="home-nav">
        <Link href="/" className="home-brand"><VouchVaultLogo size={27}/><span>VOUCHVAULT</span></Link>
        <nav aria-label="Main navigation"><a href="#products">Products</a><a href="#how-it-works">How it works</a><a href="#principle">Documentation</a></nav>
        <Link className="home-nav-cta" href="/growth">Open Growth <span aria-hidden="true">↗</span></Link>
      </header>

      <section className="home-hero">
        <div className="hero-copy">
          <div className="home-kicker"><span/> VERIFIABLE STARTUP INFRASTRUCTURE</div>
          <h1>VouchVault</h1>
          <p className="hero-promise">Verify tokenomics. Fund growth.<br/><em>Make every decision accountable.</em></p>
          <p className="hero-summary">A clear financial record for startup tokenomics and creator campaigns. Solana records the money. Evidence records what was submitted. People make the decisions.</p>
          <div className="hero-actions"><Link className="button-primary" href="/tokenomics">Explore Tokenomics Verifier <span aria-hidden="true">↗</span></Link><Link className="button-secondary" href="/growth">Explore VouchVault Growth <span aria-hidden="true">↗</span></Link></div>
          <div className="hero-note"><span className="status-led"/> DEVNET DEMONSTRATION <span className="note-divider">·</span> TEST TOKENS HAVE NO REAL VALUE</div>
        </div>
        <div className="hero-art"><div className="art-label">A CAMPAIGN, MADE TRACEABLE <span>01 — 04</span></div><PlatformMap/><div className="art-caption"><span>ON-CHAIN</span> custody and settlement <span className="caption-dot">·</span> <span>OFF-CHAIN</span> brief and evidence</div></div>
      </section>

      <section className="products-section" id="products">
        <div className="section-heading"><div><div className="home-kicker">TWO CAPABILITIES, ONE STANDARD</div><h2>Trust the record.<br/><em>See the context.</em></h2></div><p>Each product has a distinct role and separate Solana program authority. Together they make claims easier to inspect and campaign decisions easier to follow.</p></div>
        <div className="product-cards">
          <article className="product-card token-card"><div className="product-index">01 <span>VERIFICATION</span></div><div className="product-mark token-mark" aria-hidden="true"><svg viewBox="0 0 48 48"><path d="M24 4 41 14v20L24 44 7 34V14L24 4Z"/><path d="m16 24 5 5 11-12"/></svg></div><h3>Tokenomics Verifier</h3><p>Compare a startup’s tokenomics claims with current Solana evidence, including supply, allocations, authorities and vesting.</p><ul><li>Inspect on-chain configuration</li><li>Review deterministic claim checks</li><li>See evidence behind each finding</li></ul><Link href="/tokenomics" className="card-link">Explore Tokenomics Verifier <span aria-hidden="true">↗</span></Link></article>
          <article className="product-card growth-card"><div className="product-index">02 <span>CAMPAIGN ESCROW</span></div><div className="product-mark growth-mark" aria-hidden="true"><svg viewBox="0 0 48 48"><rect x="7" y="12" width="22" height="25" rx="5"/><path d="M18 7v5m0 25v4m12-18h9m-3-4 4 4-4 4M11 25h9m-4-4 4 4-4 4"/></svg></div><h3>VouchVault Growth</h3><p>Fund creator campaigns through controlled escrow, inspect submitted deliverables and trace payout, refund or dispute outcomes.</p><ul><li>Campaign specific escrow accounts</li><li>Explicit terms and participant decisions</li><li>Evidence provenance and settlement history</li></ul><Link href="/growth" className="card-link">Explore VouchVault Growth <span aria-hidden="true">↗</span></Link></article>
        </div>
      </section>

      <section className="principle-section" id="how-it-works"><div id="principle" className="principle-top"><div className="home-kicker">THE VOUCHVAULT PRINCIPLE</div><h2>Each claim has<br/><em>its own kind of proof.</em></h2></div><div className="principle-grid"><div><b>01 / SOLANA</b><h3>Records the money</h3><p>Program state and token accounts show custody, transfers and settlement.</p></div><div><b>02 / EVIDENCE</b><h3>Records what was submitted</h3><p>References and hashes preserve a trace of submitted materials and retrieval context.</p></div><div><b>03 / PEOPLE</b><h3>Make the decisions</h3><p>Authorized wallets select creators and approve, dispute or resolve campaign work.</p></div><div><b>04 / AI</b><h3>Helps explain information</h3><p>AI can summarize public evidence. It never controls campaign funds or decisions.</p></div></div></section>
      <footer className="home-footer"><Link href="/" className="home-brand"><VouchVaultLogo size={22}/><span>VOUCHVAULT</span></Link><span>Devnet demonstration · not for real money or Mainnet</span><div><Link href="/tokenomics">Tokenomics Verifier</Link><Link href="/growth">Growth</Link><a href="https://github.com" rel="noreferrer">Repository</a></div></footer>
    </main>
  );
}
