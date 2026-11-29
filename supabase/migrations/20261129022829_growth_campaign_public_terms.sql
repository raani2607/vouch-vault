-- Drafts may exist before an on-chain PDA; retain approved public terms separately
-- from the startup's private brief.
alter table public.growth_campaigns
  alter column campaign_pda drop not null;

alter table public.growth_campaigns
  add constraint growth_campaigns_pda_format_check
  check (campaign_pda is null or campaign_pda ~ '^[1-9A-HJ-NP-Za-km-z]{32,44}$');

alter table public.growth_campaigns
  add column public_terms text not null default '' check (length(public_terms) <= 12000);

create index growth_campaigns_drafts_idx
  on public.growth_campaigns (startup_wallet, updated_at desc)
  where campaign_pda is null;
