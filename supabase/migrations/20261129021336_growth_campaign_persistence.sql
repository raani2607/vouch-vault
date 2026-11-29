-- Additive Growth metadata schema. Financial state remains authoritative on Solana.
create extension if not exists pgcrypto with schema extensions;

create type public.growth_visibility as enum ('private', 'public');
create type public.growth_verification_status as enum ('unverified', 'self_reported', 'verified', 'suspended');
create type public.growth_evidence_provenance as enum ('user_submitted_claim', 'third_party_report', 'signed_attestation', 'on_chain_fact', 'ai_interpretation');
create type public.growth_evidence_privacy as enum ('private', 'participants', 'public');

create table public.wallet_identities (
  wallet text primary key check (wallet ~ '^[1-9A-HJ-NP-Za-km-z]{32,44}$'),
  created_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  revoked_at timestamptz,
  expires_at timestamptz
);

create table public.wallet_challenges (
  nonce_hash bytea primary key check (octet_length(nonce_hash) = 32),
  wallet text not null check (wallet ~ '^[1-9A-HJ-NP-Za-km-z]{32,44}$'),
  domain text not null,
  origin text not null,
  cluster text not null check (cluster in ('devnet', 'localnet')),
  issued_at timestamptz not null,
  expires_at timestamptz not null,
  used_at timestamptz,
  check (expires_at > issued_at)
);
create index wallet_challenges_expiry_idx on public.wallet_challenges (expires_at);
create index wallet_challenges_wallet_issued_idx on public.wallet_challenges (wallet, issued_at desc);

create table public.wallet_sessions (
  session_hash bytea primary key check (octet_length(session_hash) = 32),
  wallet text not null references public.wallet_identities(wallet) on delete cascade,
  issued_at timestamptz not null default now(),
  expires_at timestamptz not null,
  last_seen_at timestamptz not null default now(),
  revoked_at timestamptz,
  check (expires_at > issued_at)
);
create index wallet_sessions_wallet_idx on public.wallet_sessions(wallet, expires_at desc);

create table public.startup_profiles (
  id uuid primary key default gen_random_uuid(),
  owner_wallet text not null unique references public.wallet_identities(wallet),
  display_name text not null check (length(display_name) between 1 and 120),
  logo_reference text,
  description text not null default '' check (length(description) <= 4000),
  website text,
  verification_status public.growth_verification_status not null default 'unverified',
  metadata jsonb not null default '{}'::jsonb check (jsonb_typeof(metadata) = 'object'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.creator_profiles (
  id uuid primary key default gen_random_uuid(),
  owner_wallet text not null unique references public.wallet_identities(wallet),
  display_name text not null check (length(display_name) between 1 and 120),
  social_handles jsonb not null default '[]'::jsonb check (jsonb_typeof(social_handles) = 'array'),
  description text not null default '' check (length(description) <= 4000),
  content_categories text[] not null default '{}',
  portfolio_references jsonb not null default '[]'::jsonb check (jsonb_typeof(portfolio_references) = 'array'),
  payout_wallet text not null check (payout_wallet ~ '^[1-9A-HJ-NP-Za-km-z]{32,44}$'),
  verification_status public.growth_verification_status not null default 'unverified',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.growth_campaigns (
  id uuid primary key default gen_random_uuid(),
  campaign_pda text not null unique check (campaign_pda ~ '^[1-9A-HJ-NP-Za-km-z]{32,44}$'),
  startup_wallet text not null references public.wallet_identities(wallet),
  selected_creator_wallet text references public.wallet_identities(wallet),
  title text not null check (length(title) between 1 and 180),
  public_summary text not null default '' check (length(public_summary) <= 5000),
  private_brief text not null default '',
  deliverable_specification jsonb not null default '{}'::jsonb check (jsonb_typeof(deliverable_specification) = 'object'),
  on_chain_status text not null default 'draft',
  publication_status text not null default 'draft' check (publication_status in ('draft', 'published', 'unlisted', 'archived')),
  terms_version text not null,
  terms_hash bytea not null check (octet_length(terms_hash) = 32),
  settlement_policy_hash bytea not null check (octet_length(settlement_policy_hash) = 32),
  visibility public.growth_visibility not null default 'private',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index growth_campaigns_discovery_idx on public.growth_campaigns (created_at desc, campaign_pda) where visibility = 'public' and publication_status = 'published';
create index growth_campaigns_startup_idx on public.growth_campaigns (startup_wallet, updated_at desc);
create index growth_campaigns_creator_idx on public.growth_campaigns (selected_creator_wallet, updated_at desc);

create table public.growth_proposals (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.growth_campaigns(id) on delete cascade,
  creator_wallet text not null references public.wallet_identities(wallet),
  proposal_content text not null,
  proposed_deliverables jsonb not null default '{}'::jsonb check (jsonb_typeof(proposed_deliverables) = 'object'),
  submitted_at timestamptz not null default now(),
  selection_state text not null default 'pending' check (selection_state in ('pending', 'selected', 'not_selected', 'withdrawn')),
  unique (campaign_id, creator_wallet)
);
create index growth_proposals_campaign_idx on public.growth_proposals (campaign_id, submitted_at desc);
create index growth_proposals_creator_idx on public.growth_proposals (creator_wallet, submitted_at desc);

create table public.growth_evidence (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.growth_campaigns(id) on delete cascade,
  proposal_id uuid references public.growth_proposals(id) on delete set null,
  submitter_wallet text not null references public.wallet_identities(wallet),
  evidence_type text not null,
  canonical_url text not null,
  content_hash bytea check (content_hash is null or octet_length(content_hash) = 32),
  retrieved_at timestamptz,
  provenance public.growth_evidence_provenance not null default 'user_submitted_claim',
  verification_status text not null default 'unverified',
  privacy_classification public.growth_evidence_privacy not null default 'participants',
  provenance_metadata jsonb not null default '{}'::jsonb check (jsonb_typeof(provenance_metadata) = 'object'),
  created_at timestamptz not null default now()
);
create index growth_evidence_campaign_idx on public.growth_evidence (campaign_id, created_at desc);

create table public.growth_campaign_reports (
  id uuid primary key default gen_random_uuid(),
  campaign_pda text not null references public.growth_campaigns(campaign_pda),
  on_chain_state_snapshot jsonb not null check (jsonb_typeof(on_chain_state_snapshot) = 'object'),
  transaction_signatures text[] not null default '{}',
  evidence_references uuid[] not null default '{}',
  settlement_refund_information jsonb not null default '{}'::jsonb check (jsonb_typeof(settlement_refund_information) = 'object'),
  generated_at timestamptz not null default now()
);
create index growth_campaign_reports_campaign_idx on public.growth_campaign_reports (campaign_pda, generated_at desc);

-- All application access goes through server handlers which verify wallet signatures
-- and campaign ownership. Browser roles receive no direct table privileges.
alter table public.wallet_identities enable row level security;
alter table public.wallet_challenges enable row level security;
alter table public.wallet_sessions enable row level security;
alter table public.startup_profiles enable row level security;
alter table public.creator_profiles enable row level security;
alter table public.growth_campaigns enable row level security;
alter table public.growth_proposals enable row level security;
alter table public.growth_evidence enable row level security;
alter table public.growth_campaign_reports enable row level security;

revoke all on public.wallet_identities, public.wallet_challenges, public.wallet_sessions,
  public.startup_profiles, public.creator_profiles, public.growth_campaigns,
  public.growth_proposals, public.growth_evidence, public.growth_campaign_reports
  from anon, authenticated;
grant all on public.wallet_identities, public.wallet_challenges, public.wallet_sessions,
  public.startup_profiles, public.creator_profiles, public.growth_campaigns,
  public.growth_proposals, public.growth_evidence, public.growth_campaign_reports
  to service_role;

create or replace function public.set_growth_updated_at()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at = now();
  return new;
end;
$$;
revoke all on function public.set_growth_updated_at() from public, anon, authenticated;

create trigger startup_profiles_updated_at before update on public.startup_profiles
  for each row execute function public.set_growth_updated_at();
create trigger creator_profiles_updated_at before update on public.creator_profiles
  for each row execute function public.set_growth_updated_at();
create trigger growth_campaigns_updated_at before update on public.growth_campaigns
  for each row execute function public.set_growth_updated_at();
