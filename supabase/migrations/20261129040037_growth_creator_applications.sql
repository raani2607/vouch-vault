-- Campaign-scoped creator application state with startup-owned review decisions.
alter table public.growth_evidence
  add column ai_review jsonb not null default '{}'::jsonb check (jsonb_typeof(ai_review) = 'object');

create table public.growth_creator_applications (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.growth_campaigns(id) on delete cascade,
  creator_wallet text not null references public.wallet_identities(wallet) on delete cascade,
  application_content text not null check (length(application_content) between 1 and 8000),
  application_state text not null default 'pending'
    check (application_state in ('pending', 'approved', 'rejected', 'withdrawn')),
  submitted_at timestamptz not null default now(),
  reviewed_at timestamptz,
  reviewer_wallet text references public.wallet_identities(wallet),
  reviewer_notes text not null default '' check (length(reviewer_notes) <= 4000),
  unique (campaign_id, creator_wallet),
  check ((application_state = 'pending' and reviewed_at is null and reviewer_wallet is null)
    or (application_state <> 'pending' and reviewed_at is not null and reviewer_wallet is not null))
);
create index growth_creator_applications_campaign_idx
  on public.growth_creator_applications (campaign_id, application_state, submitted_at desc);
create index growth_creator_applications_creator_idx
  on public.growth_creator_applications (creator_wallet, submitted_at desc);

alter table public.growth_creator_applications enable row level security;
revoke all on public.growth_creator_applications from anon, authenticated;
grant all on public.growth_creator_applications to service_role;
