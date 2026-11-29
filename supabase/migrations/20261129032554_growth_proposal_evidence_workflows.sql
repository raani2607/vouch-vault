-- Additive durable workflow details; chain state remains the financial authority.
alter table public.growth_proposals
  add column proposed_price_base_units numeric(30, 0),
  add column proposed_terms jsonb not null default '{}'::jsonb check (jsonb_typeof(proposed_terms) = 'object'),
  add column selection_decision text check (selection_decision in ('selected', 'not_selected', 'withdrawn')),
  add column selected_at timestamptz,
  add column chain_transaction_signature text;

alter table public.growth_evidence
  add column retrieval_url text,
  add column retrieval_error text,
  add column retrieved_excerpt text check (retrieved_excerpt is null or length(retrieved_excerpt) <= 20000),
  add column verification_result jsonb not null default '{}'::jsonb check (jsonb_typeof(verification_result) = 'object'),
  add column reviewer_decision_reference text,
  add column chain_transaction_signature text,
  add column on_chain_evidence_url_hash bytea check (on_chain_evidence_url_hash is null or octet_length(on_chain_evidence_url_hash) = 32),
  add column on_chain_content_hash bytea check (on_chain_content_hash is null or octet_length(on_chain_content_hash) = 32);

create index growth_evidence_submitter_idx on public.growth_evidence (submitter_wallet, created_at desc);
create index growth_proposals_selected_idx on public.growth_proposals (campaign_id, selection_state, submitted_at desc);

create or replace function public.reconcile_growth_proposal_selection(
  p_campaign_id uuid, p_proposal_id uuid, p_creator_wallet text, p_signature text
) returns boolean
language plpgsql security invoker set search_path = '' as $$
declare
  v_campaign_pda text;
  v_updated integer;
begin
  if not exists (select 1 from public.growth_proposals
    where id = p_proposal_id and campaign_id = p_campaign_id and creator_wallet = p_creator_wallet) then
    return false;
  end if;
  update public.growth_campaigns
    set selected_creator_wallet = p_creator_wallet, on_chain_status = 'selected', updated_at = now()
    where id = p_campaign_id and campaign_pda is not null
    returning campaign_pda into v_campaign_pda;
  if v_campaign_pda is null then return false; end if;

  update public.growth_proposals
    set selection_state = case when creator_wallet = p_creator_wallet then 'selected' else 'not_selected' end,
        selection_decision = case when creator_wallet = p_creator_wallet then 'selected' else 'not_selected' end,
        selected_at = case when creator_wallet = p_creator_wallet then now() else null end,
        chain_transaction_signature = case when creator_wallet = p_creator_wallet then p_signature else chain_transaction_signature end
    where campaign_id = p_campaign_id;
  get diagnostics v_updated = row_count;
  return v_updated > 0;
end;
$$;
revoke all on function public.reconcile_growth_proposal_selection(uuid, uuid, text, text) from public, anon, authenticated;
grant execute on function public.reconcile_growth_proposal_selection(uuid, uuid, text, text) to service_role;
