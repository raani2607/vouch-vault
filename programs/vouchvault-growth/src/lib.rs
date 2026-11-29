use anchor_lang::prelude::*;
use anchor_spl::associated_token::AssociatedToken;
use anchor_spl::token::{self, Mint, Token, TokenAccount, Transfer};

declare_id!("CBaXRnfCpbwwoUb6dKdvkM4BdCcr2tkFGzo3aMjmQCZU");

const REVIEW_MAX_SECONDS: i64 = 14 * 24 * 60 * 60;
const DISPUTE_FALLBACK_SECONDS: i64 = 7 * 24 * 60 * 60;
// SHA-256 of: VouchVault Growth Settlement Policy v1: creator acceptance of immutable campaign terms before funding; startup review window; startup accepts or disputes; resolver decides release or refund; after exactly 604800 seconds without resolver decision from dispute escalation anyone may split remaining campaign budget 50/50, floor half to creator and remainder to startup.
const SETTLEMENT_POLICY_HASH: [u8; 32] = [
    0x08, 0xbd, 0x44, 0x64, 0x12, 0x6d, 0x5b, 0x42, 0x91, 0x48, 0x2a, 0xaf, 0xe1, 0x92, 0x3d, 0xcd,
    0x9c, 0xde, 0xbe, 0xf0, 0x60, 0xe9, 0x74, 0x8e, 0xa6, 0x89, 0x81, 0x52, 0x2b, 0x1c, 0x88, 0xa4,
];

#[program]
pub mod vouchvault_growth {
    use super::*;

    pub fn initialize_config(ctx: Context<InitializeConfig>, resolver: Pubkey) -> Result<()> {
        require!(resolver != Pubkey::default(), GrowthError::InvalidAuthority);
        require!(ctx.accounts.mint.decimals == 6, GrowthError::InvalidMint);
        let config = &mut ctx.accounts.config;
        config.admin = ctx.accounts.admin.key();
        config.resolver = resolver;
        config.mint = ctx.accounts.mint.key();
        config.token_program = ctx.accounts.token_program.key();
        config.paused = false;
        config.version = 1;
        config.bump = ctx.bumps.config;
        emit!(ConfigInitialized {
            version: config.version,
            admin: config.admin,
            resolver,
            mint: config.mint,
        });
        Ok(())
    }

    pub fn set_paused(ctx: Context<AdminConfig>, paused: bool) -> Result<()> {
        ctx.accounts.config.paused = paused;
        emit!(PauseChanged {
            paused,
            authority: ctx.accounts.admin.key(),
        });
        Ok(())
    }

    pub fn set_resolver(ctx: Context<AdminConfig>, resolver: Pubkey) -> Result<()> {
        require!(resolver != Pubkey::default(), GrowthError::InvalidAuthority);
        ctx.accounts.config.resolver = resolver;
        emit!(ResolverChanged {
            resolver,
            authority: ctx.accounts.admin.key(),
        });
        Ok(())
    }

    pub fn set_admin(ctx: Context<AdminConfig>, admin: Pubkey) -> Result<()> {
        require!(admin != Pubkey::default(), GrowthError::InvalidAuthority);
        ctx.accounts.config.admin = admin;
        emit!(AdminChanged {
            admin,
            authority: ctx.accounts.admin.key()
        });
        Ok(())
    }

    pub fn create_startup_profile(
        ctx: Context<CreateStartupProfile>,
        metadata_hash: [u8; 32],
    ) -> Result<()> {
        let profile = &mut ctx.accounts.profile;
        profile.authority = ctx.accounts.authority.key();
        profile.metadata_hash = metadata_hash;
        profile.bump = ctx.bumps.profile;
        emit!(ProfileCreated {
            authority: profile.authority,
            creator: false,
        });
        Ok(())
    }

    pub fn create_creator_profile(
        ctx: Context<CreateCreatorProfile>,
        metadata_hash: [u8; 32],
    ) -> Result<()> {
        let profile = &mut ctx.accounts.profile;
        profile.authority = ctx.accounts.authority.key();
        profile.metadata_hash = metadata_hash;
        profile.bump = ctx.bumps.profile;
        emit!(ProfileCreated {
            authority: profile.authority,
            creator: true,
        });
        Ok(())
    }

    #[allow(clippy::too_many_arguments)]
    pub fn create_campaign(
        ctx: Context<CreateCampaign>,
        campaign_id: u64,
        terms_hash: [u8; 32],
        brief_reference_hash: [u8; 32],
        budget: u64,
        deadline: i64,
        review_seconds: i64,
    ) -> Result<()> {
        require!(!ctx.accounts.config.paused, GrowthError::Paused);
        require!(ctx.accounts.mint.decimals == 6, GrowthError::InvalidMint);
        require!(budget > 0, GrowthError::InvalidAmount);
        let now = Clock::get()?.unix_timestamp;
        require!(deadline > now, GrowthError::InvalidDeadline);
        require!(
            review_seconds > 0 && review_seconds <= REVIEW_MAX_SECONDS,
            GrowthError::InvalidReviewPeriod
        );
        let campaign_key = ctx.accounts.campaign.key();
        let campaign = &mut ctx.accounts.campaign;
        campaign.startup = ctx.accounts.startup.key();
        campaign.creator = Pubkey::default();
        campaign.mint = ctx.accounts.mint.key();
        campaign.id = campaign_id;
        campaign.terms_hash = terms_hash;
        campaign.settlement_policy_hash = SETTLEMENT_POLICY_HASH;
        campaign.creator_accepted_terms_hash = [0; 32];
        campaign.creator_accepted_at = 0;
        campaign.creator_accepted = false;
        campaign.brief_reference_hash = brief_reference_hash;
        campaign.budget = budget;
        campaign.funded = 0;
        campaign.released = 0;
        campaign.refunded = 0;
        campaign.deadline = deadline;
        campaign.review_seconds = review_seconds;
        campaign.submitted_at = 0;
        campaign.evidence_url_hash = [0; 32];
        campaign.evidence_content_hash = [0; 32];
        campaign.decision_hash = [0; 32];
        campaign.dispute_reason_hash = [0; 32];
        campaign.decision_at = 0;
        campaign.state = CampaignState::Open;
        campaign.bump = ctx.bumps.campaign;
        campaign.vault = ctx.accounts.vault.key();
        campaign.unaccounted_tokens = ctx.accounts.vault.amount;
        campaign.surplus_recovered = false;
        emit!(CampaignCreated {
            campaign: campaign_key,
            startup: campaign.startup,
            campaign_id,
            mint: campaign.mint,
            budget,
            terms_hash,
        });
        Ok(())
    }

    pub fn submit_proposal(ctx: Context<SubmitProposal>, proposal_hash: [u8; 32]) -> Result<()> {
        require!(
            ctx.accounts.campaign.state == CampaignState::Open,
            GrowthError::InvalidState
        );
        let proposal = &mut ctx.accounts.proposal;
        proposal.campaign = ctx.accounts.campaign.key();
        proposal.creator = ctx.accounts.creator.key();
        proposal.proposal_hash = proposal_hash;
        proposal.selected = false;
        proposal.bump = ctx.bumps.proposal;
        emit!(ProposalSubmitted {
            campaign: proposal.campaign,
            creator: proposal.creator,
            proposal_hash,
        });
        Ok(())
    }

    pub fn select_creator(ctx: Context<SelectCreator>) -> Result<()> {
        require!(
            ctx.accounts.campaign.state == CampaignState::Open,
            GrowthError::InvalidState
        );
        let proposal = &mut ctx.accounts.proposal;
        require!(!proposal.selected, GrowthError::InvalidState);
        proposal.selected = true;
        let campaign = &mut ctx.accounts.campaign;
        campaign.creator = proposal.creator;
        campaign.state = CampaignState::Selected;
        emit!(CreatorSelected {
            campaign: campaign.key(),
            startup: campaign.startup,
            creator: campaign.creator,
        });
        Ok(())
    }

    pub fn accept_campaign_terms(ctx: Context<AcceptCampaignTerms>) -> Result<()> {
        let campaign = &mut ctx.accounts.campaign;
        require!(
            campaign.state == CampaignState::Selected,
            GrowthError::InvalidState
        );
        require!(!campaign.creator_accepted, GrowthError::InvalidState);
        require!(
            campaign.settlement_policy_hash == SETTLEMENT_POLICY_HASH,
            GrowthError::InvalidPolicy
        );
        campaign.creator_accepted_terms_hash = campaign.terms_hash;
        campaign.creator_accepted_at = Clock::get()?.unix_timestamp;
        campaign.creator_accepted = true;
        emit!(TermsAccepted {
            campaign: campaign.key(),
            creator: campaign.creator,
            terms_hash: campaign.terms_hash,
            settlement_policy_hash: campaign.settlement_policy_hash,
            accepted_at: campaign.creator_accepted_at,
        });
        Ok(())
    }

    pub fn fund_campaign(ctx: Context<FundCampaign>) -> Result<()> {
        require!(!ctx.accounts.config.paused, GrowthError::Paused);
        require!(
            ctx.accounts.campaign.state == CampaignState::Selected,
            GrowthError::InvalidState
        );
        require!(
            ctx.accounts.campaign.creator_accepted,
            GrowthError::TermsNotAccepted
        );
        require!(
            ctx.accounts.campaign.creator_accepted_terms_hash == ctx.accounts.campaign.terms_hash,
            GrowthError::TermsNotAccepted
        );
        require!(
            ctx.accounts.campaign.settlement_policy_hash == SETTLEMENT_POLICY_HASH,
            GrowthError::InvalidPolicy
        );
        require!(
            ctx.accounts.campaign.mint == ctx.accounts.mint.key()
                && ctx.accounts.config.mint == ctx.accounts.mint.key(),
            GrowthError::InvalidMint
        );
        let amount = ctx.accounts.campaign.budget;
        let before_vault = ctx.accounts.vault.amount;
        token::transfer(
            CpiContext::new(
                ctx.accounts.token_program.key(),
                Transfer {
                    from: ctx.accounts.startup_tokens.to_account_info(),
                    to: ctx.accounts.vault.to_account_info(),
                    authority: ctx.accounts.startup.to_account_info(),
                },
            ),
            amount,
        )?;
        ctx.accounts.vault.reload()?;
        let delta = ctx
            .accounts
            .vault
            .amount
            .checked_sub(before_vault)
            .ok_or(GrowthError::Accounting)?;
        require!(delta == amount, GrowthError::Accounting);
        let campaign = &mut ctx.accounts.campaign;
        campaign.funded = amount;
        campaign.unaccounted_tokens = before_vault;
        campaign.state = CampaignState::Funded;
        emit!(CampaignFunded {
            campaign: campaign.key(),
            startup: campaign.startup,
            amount,
            vault: ctx.accounts.vault.key(),
        });
        Ok(())
    }

    pub fn submit_evidence(
        ctx: Context<SubmitEvidence>,
        evidence_url_hash: [u8; 32],
        evidence_content_hash: [u8; 32],
    ) -> Result<()> {
        require!(
            ctx.accounts.campaign.state == CampaignState::Funded,
            GrowthError::InvalidState
        );
        let now = Clock::get()?.unix_timestamp;
        require!(
            now <= ctx.accounts.campaign.deadline,
            GrowthError::DeadlinePassed
        );
        let campaign = &mut ctx.accounts.campaign;
        require!(
            campaign.creator == ctx.accounts.creator.key(),
            GrowthError::Unauthorized
        );
        campaign.evidence_url_hash = evidence_url_hash;
        campaign.evidence_content_hash = evidence_content_hash;
        campaign.submitted_at = now;
        campaign.state = CampaignState::Submitted;
        emit!(EvidenceSubmitted {
            campaign: campaign.key(),
            creator: campaign.creator,
            evidence_url_hash,
            evidence_content_hash,
            submitted_at: now,
        });
        Ok(())
    }

    pub fn accept_submission(ctx: Context<SettleByStartup>) -> Result<()> {
        require!(
            ctx.accounts.campaign.state == CampaignState::Submitted,
            GrowthError::InvalidState
        );
        let now = Clock::get()?.unix_timestamp;
        require!(
            review_is_open(
                ctx.accounts.campaign.submitted_at,
                ctx.accounts.campaign.review_seconds,
                now
            )?,
            GrowthError::ReviewPeriodPassed
        );
        settle_to_creator(
            SettleAccounts {
                campaign: &mut ctx.accounts.campaign,
                vault: &mut ctx.accounts.vault,
                creator_tokens: &ctx.accounts.creator_tokens,
                startup_tokens: &ctx.accounts.creator_tokens,
                token_program: &ctx.accounts.token_program,
            },
            SettlementKind::Accepted,
            [0; 32],
            now,
        )
    }

    pub fn dispute_submission(ctx: Context<DisputeByStartup>, reason_hash: [u8; 32]) -> Result<()> {
        require!(
            ctx.accounts.campaign.state == CampaignState::Submitted,
            GrowthError::InvalidState
        );
        let now = Clock::get()?.unix_timestamp;
        require!(
            review_is_open(
                ctx.accounts.campaign.submitted_at,
                ctx.accounts.campaign.review_seconds,
                now
            )?,
            GrowthError::ReviewPeriodPassed
        );
        let campaign = &mut ctx.accounts.campaign;
        campaign.state = CampaignState::Disputed;
        campaign.dispute_reason_hash = reason_hash;
        campaign.decision_at = now;
        emit!(SubmissionDisputed {
            campaign: campaign.key(),
            startup: campaign.startup,
            reason_hash,
            at: now,
        });
        Ok(())
    }

    pub fn escalate_unreviewed(ctx: Context<EscalateUnreviewed>) -> Result<()> {
        require!(
            ctx.accounts.campaign.state == CampaignState::Submitted,
            GrowthError::InvalidState
        );
        let now = Clock::get()?.unix_timestamp;
        require!(
            !review_is_open(
                ctx.accounts.campaign.submitted_at,
                ctx.accounts.campaign.review_seconds,
                now
            )?,
            GrowthError::ReviewPeriodActive
        );
        let campaign = &mut ctx.accounts.campaign;
        campaign.state = CampaignState::Disputed;
        campaign.decision_hash = [0; 32];
        campaign.decision_at = now;
        emit!(ReviewEscalated {
            campaign: campaign.key(),
            resolver: ctx.accounts.config.resolver,
            at: now,
        });
        Ok(())
    }

    pub fn resolve_dispute(
        ctx: Context<ResolveDispute>,
        outcome: DisputeOutcome,
        decision_hash: [u8; 32],
    ) -> Result<()> {
        require!(
            ctx.accounts.campaign.state == CampaignState::Disputed,
            GrowthError::InvalidState
        );
        let now = Clock::get()?.unix_timestamp;
        match outcome {
            DisputeOutcome::ReleaseToCreator => {
                settle_to_creator(
                    SettleAccounts {
                        campaign: &mut ctx.accounts.campaign,
                        vault: &mut ctx.accounts.vault,
                        creator_tokens: &ctx.accounts.creator_tokens,
                        startup_tokens: &ctx.accounts.startup_tokens,
                        token_program: &ctx.accounts.token_program,
                    },
                    SettlementKind::ResolvedPaid,
                    decision_hash,
                    now,
                )?;
            }
            DisputeOutcome::RefundToStartup => {
                settle_to_startup(
                    SettleAccounts {
                        campaign: &mut ctx.accounts.campaign,
                        vault: &mut ctx.accounts.vault,
                        creator_tokens: &ctx.accounts.creator_tokens,
                        startup_tokens: &ctx.accounts.startup_tokens,
                        token_program: &ctx.accounts.token_program,
                    },
                    SettlementKind::ResolvedRefund,
                    decision_hash,
                    now,
                )?;
            }
        }
        ctx.accounts.campaign.decision_hash = decision_hash;
        ctx.accounts.campaign.decision_at = now;
        Ok(())
    }

    /// After seven days without a resolver action, settle the precommitted
    /// 50/50 fallback. Any odd base unit returns to the startup.
    pub fn resolve_dispute_fallback(ctx: Context<ResolveDisputeFallback>) -> Result<()> {
        require!(
            ctx.accounts.campaign.state == CampaignState::Disputed,
            GrowthError::InvalidState
        );
        let now = Clock::get()?.unix_timestamp;
        require!(
            fallback_is_ready(ctx.accounts.campaign.decision_at, now)?,
            GrowthError::FallbackNotReady
        );
        let campaign = &mut ctx.accounts.campaign;
        let amount = campaign
            .funded
            .checked_sub(campaign.released)
            .and_then(|remaining| remaining.checked_sub(campaign.refunded))
            .ok_or(GrowthError::Accounting)?;
        require!(
            amount == campaign.budget && amount > 0,
            GrowthError::Accounting
        );
        let (creator_amount, startup_amount) = dispute_fallback_split(amount);
        let id = campaign.id.to_le_bytes();
        let bump = [campaign.bump];
        let seeds: &[&[u8]] = &[b"campaign", campaign.startup.as_ref(), &id, &bump];
        if creator_amount > 0 {
            token::transfer(
                CpiContext::new_with_signer(
                    ctx.accounts.token_program.key(),
                    Transfer {
                        from: ctx.accounts.vault.to_account_info(),
                        to: ctx.accounts.creator_tokens.to_account_info(),
                        authority: campaign.to_account_info(),
                    },
                    &[seeds],
                ),
                creator_amount,
            )?;
        }
        if startup_amount > 0 {
            token::transfer(
                CpiContext::new_with_signer(
                    ctx.accounts.token_program.key(),
                    Transfer {
                        from: ctx.accounts.vault.to_account_info(),
                        to: ctx.accounts.startup_tokens.to_account_info(),
                        authority: campaign.to_account_info(),
                    },
                    &[seeds],
                ),
                startup_amount,
            )?;
        }
        ctx.accounts.vault.reload()?;
        require!(
            ctx.accounts.vault.amount >= campaign.unaccounted_tokens,
            GrowthError::Accounting
        );
        campaign.released = campaign
            .released
            .checked_add(creator_amount)
            .ok_or(GrowthError::Accounting)?;
        campaign.refunded = campaign
            .refunded
            .checked_add(startup_amount)
            .ok_or(GrowthError::Accounting)?;
        campaign.state = CampaignState::ResolvedSplit;
        campaign.decision_at = now;
        emit!(CampaignSettled {
            campaign: campaign.key(),
            kind: SettlementKind::ResolvedSplit,
            amount,
            creator_amount,
            startup_amount,
            creator: campaign.creator,
            startup: campaign.startup,
            at: now,
            decision_hash: campaign.decision_hash,
        });
        Ok(())
    }

    pub fn refund_expired(ctx: Context<RefundExpired>) -> Result<()> {
        require!(
            ctx.accounts.campaign.state == CampaignState::Funded,
            GrowthError::InvalidState
        );
        let now = Clock::get()?.unix_timestamp;
        require!(
            now > ctx.accounts.campaign.deadline,
            GrowthError::DeadlineActive
        );
        settle_to_startup(
            SettleAccounts {
                campaign: &mut ctx.accounts.campaign,
                vault: &mut ctx.accounts.vault,
                creator_tokens: &ctx.accounts.startup_tokens,
                startup_tokens: &ctx.accounts.startup_tokens,
                token_program: &ctx.accounts.token_program,
            },
            SettlementKind::ExpiredRefund,
            [0; 32],
            now,
        )
    }

    pub fn cancel_unfunded(ctx: Context<CancelUnfunded>) -> Result<()> {
        require!(
            ctx.accounts.campaign.state == CampaignState::Open
                || ctx.accounts.campaign.state == CampaignState::Selected,
            GrowthError::InvalidState
        );
        ctx.accounts.campaign.state = CampaignState::Cancelled;
        emit!(CampaignCancelled {
            campaign: ctx.accounts.campaign.key(),
            startup: ctx.accounts.startup.key(),
            at: Clock::get()?.unix_timestamp,
        });
        Ok(())
    }

    pub fn recover_unsolicited(ctx: Context<RecoverUnsolicited>) -> Result<()> {
        let campaign = &mut ctx.accounts.campaign;
        require!(
            campaign.state == CampaignState::Paid
                || campaign.state == CampaignState::Refunded
                || campaign.state == CampaignState::ResolvedPaid
                || campaign.state == CampaignState::ResolvedRefund
                || campaign.state == CampaignState::ResolvedSplit
                || campaign.state == CampaignState::Cancelled,
            GrowthError::InvalidState
        );
        require!(!campaign.surplus_recovered, GrowthError::InvalidState);
        require!(
            campaign.funded
                == campaign
                    .released
                    .checked_add(campaign.refunded)
                    .ok_or(GrowthError::Accounting)?,
            GrowthError::Accounting
        );
        let amount = ctx.accounts.vault.amount;
        if amount > 0 {
            let id = campaign.id.to_le_bytes();
            let bump = [campaign.bump];
            let seeds: &[&[u8]] = &[b"campaign", campaign.startup.as_ref(), &id, &bump];
            token::transfer(
                CpiContext::new_with_signer(
                    ctx.accounts.token_program.key(),
                    Transfer {
                        from: ctx.accounts.vault.to_account_info(),
                        to: ctx.accounts.startup_tokens.to_account_info(),
                        authority: campaign.to_account_info(),
                    },
                    &[seeds],
                ),
                amount,
            )?;
            ctx.accounts.vault.reload()?;
            require!(ctx.accounts.vault.amount == 0, GrowthError::Accounting);
        }
        campaign.surplus_recovered = true;
        emit!(UnsolicitedTokensRecovered {
            campaign: campaign.key(),
            startup: campaign.startup,
            amount,
        });
        Ok(())
    }
}

fn settle_to_creator<'a, 'info>(
    accounts: SettleAccounts<'a, 'info>,
    kind: SettlementKind,
    decision_hash: [u8; 32],
    now: i64,
) -> Result<()> {
    let campaign = accounts.campaign;
    let amount = campaign
        .funded
        .checked_sub(campaign.released)
        .and_then(|remaining| remaining.checked_sub(campaign.refunded))
        .ok_or(GrowthError::Accounting)?;
    require!(
        amount == campaign.budget && amount > 0,
        GrowthError::Accounting
    );
    let id = campaign.id.to_le_bytes();
    let bump = [campaign.bump];
    let seeds: &[&[u8]] = &[b"campaign", campaign.startup.as_ref(), &id, &bump];
    token::transfer(
        CpiContext::new_with_signer(
            accounts.token_program.key(),
            Transfer {
                from: accounts.vault.to_account_info(),
                to: accounts.creator_tokens.to_account_info(),
                authority: campaign.to_account_info(),
            },
            &[seeds],
        ),
        amount,
    )?;
    accounts.vault.reload()?;
    require!(
        accounts.vault.amount >= campaign.unaccounted_tokens,
        GrowthError::Accounting
    );
    campaign.released = campaign
        .released
        .checked_add(amount)
        .ok_or(GrowthError::Accounting)?;
    campaign.state = match kind {
        SettlementKind::Accepted => CampaignState::Paid,
        SettlementKind::ResolvedPaid => CampaignState::ResolvedPaid,
        _ => return err!(GrowthError::InvalidState),
    };
    campaign.decision_hash = decision_hash;
    campaign.decision_at = now;
    emit!(CampaignSettled {
        campaign: campaign.key(),
        kind,
        amount,
        creator_amount: amount,
        startup_amount: 0,
        creator: campaign.creator,
        startup: campaign.startup,
        at: now,
        decision_hash,
    });
    Ok(())
}

fn settle_to_startup<'a, 'info>(
    accounts: SettleAccounts<'a, 'info>,
    kind: SettlementKind,
    decision_hash: [u8; 32],
    now: i64,
) -> Result<()> {
    let campaign = accounts.campaign;
    let amount = campaign
        .funded
        .checked_sub(campaign.released)
        .and_then(|remaining| remaining.checked_sub(campaign.refunded))
        .ok_or(GrowthError::Accounting)?;
    require!(
        amount == campaign.budget && amount > 0,
        GrowthError::Accounting
    );
    let id = campaign.id.to_le_bytes();
    let bump = [campaign.bump];
    let seeds: &[&[u8]] = &[b"campaign", campaign.startup.as_ref(), &id, &bump];
    token::transfer(
        CpiContext::new_with_signer(
            accounts.token_program.key(),
            Transfer {
                from: accounts.vault.to_account_info(),
                to: accounts.startup_tokens.to_account_info(),
                authority: campaign.to_account_info(),
            },
            &[seeds],
        ),
        amount,
    )?;
    accounts.vault.reload()?;
    require!(
        accounts.vault.amount >= campaign.unaccounted_tokens,
        GrowthError::Accounting
    );
    campaign.refunded = campaign
        .refunded
        .checked_add(amount)
        .ok_or(GrowthError::Accounting)?;
    campaign.state = match kind {
        SettlementKind::ResolvedRefund => CampaignState::ResolvedRefund,
        SettlementKind::ExpiredRefund => CampaignState::Refunded,
        _ => return err!(GrowthError::InvalidState),
    };
    campaign.decision_hash = decision_hash;
    campaign.decision_at = now;
    emit!(CampaignSettled {
        campaign: campaign.key(),
        kind,
        amount,
        creator_amount: 0,
        startup_amount: amount,
        creator: campaign.creator,
        startup: campaign.startup,
        at: now,
        decision_hash,
    });
    Ok(())
}

fn fallback_is_ready(dispute_at: i64, now: i64) -> Result<bool> {
    let fallback_at = dispute_at
        .checked_add(DISPUTE_FALLBACK_SECONDS)
        .ok_or(GrowthError::Accounting)?;
    Ok(now >= fallback_at)
}

fn review_is_open(submitted_at: i64, review_seconds: i64, now: i64) -> Result<bool> {
    let review_deadline = submitted_at
        .checked_add(review_seconds)
        .ok_or(GrowthError::Accounting)?;
    Ok(now <= review_deadline)
}

fn dispute_fallback_split(amount: u64) -> (u64, u64) {
    let creator_amount = amount / 2;
    (creator_amount, amount - creator_amount)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn fallback_is_unavailable_one_second_before_and_available_at_deadline() {
        let disputed_at = 1_800_000_000;
        let deadline = disputed_at + DISPUTE_FALLBACK_SECONDS;
        assert!(!fallback_is_ready(disputed_at, deadline - 1).unwrap());
        assert!(fallback_is_ready(disputed_at, deadline).unwrap());
        assert!(fallback_is_ready(disputed_at, deadline + 1).unwrap());
    }

    #[test]
    fn fallback_deadline_overflow_is_rejected() {
        assert!(fallback_is_ready(i64::MAX, i64::MAX).is_err());
    }

    #[test]
    fn review_deadline_boundary_keeps_review_open_until_exact_deadline() {
        let submitted_at = 1_800_000_000i64;
        let review_seconds = 48 * 60 * 60;
        let deadline = submitted_at.checked_add(review_seconds).unwrap();
        assert!(review_is_open(submitted_at, review_seconds, submitted_at).unwrap());
        assert!(review_is_open(submitted_at, review_seconds, deadline).unwrap());
        assert!(!review_is_open(submitted_at, review_seconds, deadline + 1).unwrap());
        assert!(review_is_open(i64::MAX, 1, i64::MAX).is_err());
    }

    #[test]
    fn fallback_split_conserves_even_odd_and_maximum_u64_amounts() {
        assert_eq!(dispute_fallback_split(100), (50, 50));
        assert_eq!(dispute_fallback_split(101), (50, 51));
        let (creator, startup) = dispute_fallback_split(u64::MAX);
        assert_eq!(creator as u128 + startup as u128, u64::MAX as u128);
        assert_eq!(startup, creator + 1);
    }
}

#[derive(Accounts)]
pub struct InitializeConfig<'info> {
    #[account(mut)]
    pub admin: Signer<'info>,
    #[account(init, payer = admin, space = 8 + GlobalConfig::INIT_SPACE, seeds = [b"global"], bump)]
    pub config: Account<'info, GlobalConfig>,
    pub mint: Account<'info, Mint>,
    pub token_program: Program<'info, Token>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct AdminConfig<'info> {
    pub admin: Signer<'info>,
    #[account(mut, seeds = [b"global"], bump = config.bump, has_one = admin)]
    pub config: Account<'info, GlobalConfig>,
}

#[derive(Accounts)]
pub struct CreateStartupProfile<'info> {
    #[account(mut)]
    pub authority: Signer<'info>,
    #[account(init, payer = authority, space = 8 + StartupProfile::INIT_SPACE, seeds = [b"startup", authority.key().as_ref()], bump)]
    pub profile: Account<'info, StartupProfile>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct CreateCreatorProfile<'info> {
    #[account(mut)]
    pub authority: Signer<'info>,
    #[account(init, payer = authority, space = 8 + CreatorProfile::INIT_SPACE, seeds = [b"creator", authority.key().as_ref()], bump)]
    pub profile: Account<'info, CreatorProfile>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
#[instruction(campaign_id: u64)]
pub struct CreateCampaign<'info> {
    #[account(mut)]
    pub startup: Signer<'info>,
    #[account(seeds = [b"global"], bump = config.bump)]
    pub config: Account<'info, GlobalConfig>,
    #[account(seeds = [b"startup", startup.key().as_ref()], bump = startup_profile.bump, constraint = startup_profile.authority == startup.key() @ GrowthError::Unauthorized)]
    pub startup_profile: Account<'info, StartupProfile>,
    #[account(address = config.mint)]
    pub mint: Account<'info, Mint>,
    #[account(init, payer = startup, space = 8 + Campaign::INIT_SPACE, seeds = [b"campaign", startup.key().as_ref(), &campaign_id.to_le_bytes()], bump)]
    pub campaign: Account<'info, Campaign>,
    #[account(init_if_needed, payer = startup, associated_token::mint = mint, associated_token::authority = campaign)]
    pub vault: Account<'info, TokenAccount>,
    pub token_program: Program<'info, Token>,
    pub associated_token_program: Program<'info, AssociatedToken>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct SubmitProposal<'info> {
    #[account(mut)]
    pub creator: Signer<'info>,
    #[account(seeds = [b"creator", creator.key().as_ref()], bump = creator_profile.bump, has_one = authority @ GrowthError::Unauthorized)]
    pub creator_profile: Account<'info, CreatorProfile>,
    /// CHECK: constrained to the creator signer for profile validation.
    pub authority: UncheckedAccount<'info>,
    #[account(mut, seeds = [b"campaign", campaign.startup.as_ref(), &campaign.id.to_le_bytes()], bump = campaign.bump)]
    pub campaign: Account<'info, Campaign>,
    #[account(init, payer = creator, space = 8 + Proposal::INIT_SPACE, seeds = [b"proposal", campaign.key().as_ref(), creator.key().as_ref()], bump)]
    pub proposal: Account<'info, Proposal>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct SelectCreator<'info> {
    pub startup: Signer<'info>,
    #[account(mut, seeds = [b"campaign", campaign.startup.as_ref(), &campaign.id.to_le_bytes()], bump = campaign.bump, has_one = startup @ GrowthError::Unauthorized)]
    pub campaign: Account<'info, Campaign>,
    #[account(mut, seeds = [b"proposal", campaign.key().as_ref(), proposal.creator.as_ref()], bump = proposal.bump, constraint = proposal.campaign == campaign.key() @ GrowthError::InvalidProposal)]
    pub proposal: Account<'info, Proposal>,
}

#[derive(Accounts)]
pub struct AcceptCampaignTerms<'info> {
    pub creator: Signer<'info>,
    #[account(mut, seeds = [b"campaign", campaign.startup.as_ref(), &campaign.id.to_le_bytes()], bump = campaign.bump, constraint = campaign.creator == creator.key() @ GrowthError::Unauthorized)]
    pub campaign: Account<'info, Campaign>,
}

#[derive(Accounts)]
pub struct FundCampaign<'info> {
    #[account(mut)]
    pub startup: Signer<'info>,
    #[account(seeds = [b"global"], bump = config.bump)]
    pub config: Account<'info, GlobalConfig>,
    #[account(mut, seeds = [b"campaign", campaign.startup.as_ref(), &campaign.id.to_le_bytes()], bump = campaign.bump, has_one = startup @ GrowthError::Unauthorized)]
    pub campaign: Account<'info, Campaign>,
    #[account(mut, token::mint = mint, token::authority = startup)]
    pub startup_tokens: Account<'info, TokenAccount>,
    #[account(address = config.mint)]
    pub mint: Account<'info, Mint>,
    #[account(mut, address = campaign.vault, associated_token::mint = mint, associated_token::authority = campaign)]
    pub vault: Account<'info, TokenAccount>,
    pub token_program: Program<'info, Token>,
    pub associated_token_program: Program<'info, AssociatedToken>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct SubmitEvidence<'info> {
    pub creator: Signer<'info>,
    #[account(mut, seeds = [b"campaign", campaign.startup.as_ref(), &campaign.id.to_le_bytes()], bump = campaign.bump)]
    pub campaign: Account<'info, Campaign>,
}

#[derive(Accounts)]
pub struct SettleByStartup<'info> {
    pub startup: Signer<'info>,
    #[account(mut, seeds = [b"campaign", campaign.startup.as_ref(), &campaign.id.to_le_bytes()], bump = campaign.bump, has_one = startup @ GrowthError::Unauthorized)]
    pub campaign: Account<'info, Campaign>,
    #[account(mut, address = campaign.vault, associated_token::mint = mint, associated_token::authority = campaign)]
    pub vault: Account<'info, TokenAccount>,
    /// CHECK: payout wallet is pinned by the campaign's selected creator.
    #[account(address = campaign.creator)]
    pub creator: UncheckedAccount<'info>,
    #[account(mut, associated_token::mint = mint, associated_token::authority = creator)]
    pub creator_tokens: Account<'info, TokenAccount>,
    #[account(address = campaign.mint)]
    pub mint: Account<'info, Mint>,
    pub token_program: Program<'info, Token>,
}

#[derive(Accounts)]
pub struct DisputeByStartup<'info> {
    pub startup: Signer<'info>,
    #[account(mut, seeds = [b"campaign", campaign.startup.as_ref(), &campaign.id.to_le_bytes()], bump = campaign.bump, has_one = startup @ GrowthError::Unauthorized)]
    pub campaign: Account<'info, Campaign>,
}

#[derive(Accounts)]
pub struct EscalateUnreviewed<'info> {
    pub party: Signer<'info>,
    #[account(mut, seeds = [b"campaign", campaign.startup.as_ref(), &campaign.id.to_le_bytes()], bump = campaign.bump, constraint = party.key() == campaign.startup || party.key() == campaign.creator @ GrowthError::Unauthorized)]
    pub campaign: Account<'info, Campaign>,
    #[account(seeds = [b"global"], bump = config.bump)]
    pub config: Account<'info, GlobalConfig>,
}

#[derive(Accounts)]
pub struct ResolveDispute<'info> {
    pub resolver: Signer<'info>,
    #[account(seeds = [b"global"], bump = config.bump, has_one = resolver @ GrowthError::Unauthorized)]
    pub config: Account<'info, GlobalConfig>,
    #[account(mut, seeds = [b"campaign", campaign.startup.as_ref(), &campaign.id.to_le_bytes()], bump = campaign.bump)]
    pub campaign: Account<'info, Campaign>,
    #[account(mut, address = campaign.vault, associated_token::mint = mint, associated_token::authority = campaign)]
    pub vault: Account<'info, TokenAccount>,
    /// CHECK: constrained to campaign creator for release outcome.
    #[account(address = campaign.creator)]
    pub creator: UncheckedAccount<'info>,
    #[account(mut, associated_token::mint = mint, associated_token::authority = creator)]
    pub creator_tokens: Account<'info, TokenAccount>,
    /// CHECK: constrained to campaign startup for refund outcome.
    #[account(address = campaign.startup)]
    pub startup: UncheckedAccount<'info>,
    #[account(mut, token::mint = mint, token::authority = startup)]
    pub startup_tokens: Account<'info, TokenAccount>,
    #[account(address = campaign.mint)]
    pub mint: Account<'info, Mint>,
    pub token_program: Program<'info, Token>,
}

#[derive(Accounts)]
pub struct ResolveDisputeFallback<'info> {
    pub caller: Signer<'info>,
    #[account(mut, seeds = [b"campaign", campaign.startup.as_ref(), &campaign.id.to_le_bytes()], bump = campaign.bump)]
    pub campaign: Account<'info, Campaign>,
    #[account(mut, address = campaign.vault, associated_token::mint = mint, associated_token::authority = campaign)]
    pub vault: Account<'info, TokenAccount>,
    /// CHECK: campaign stores the only permitted creator destination.
    #[account(address = campaign.creator)]
    pub creator: UncheckedAccount<'info>,
    #[account(mut, associated_token::mint = mint, associated_token::authority = creator)]
    pub creator_tokens: Account<'info, TokenAccount>,
    /// CHECK: campaign stores the only permitted startup destination.
    #[account(address = campaign.startup)]
    pub startup: UncheckedAccount<'info>,
    #[account(mut, token::mint = mint, token::authority = startup)]
    pub startup_tokens: Account<'info, TokenAccount>,
    #[account(address = campaign.mint)]
    pub mint: Account<'info, Mint>,
    pub token_program: Program<'info, Token>,
}

#[derive(Accounts)]
pub struct RefundExpired<'info> {
    pub caller: Signer<'info>,
    #[account(mut, seeds = [b"campaign", campaign.startup.as_ref(), &campaign.id.to_le_bytes()], bump = campaign.bump)]
    pub campaign: Account<'info, Campaign>,
    #[account(mut, address = campaign.vault, associated_token::mint = mint, associated_token::authority = campaign)]
    pub vault: Account<'info, TokenAccount>,
    /// CHECK: constrained to campaign startup for refund destination.
    #[account(address = campaign.startup)]
    pub startup: UncheckedAccount<'info>,
    #[account(mut, token::mint = mint, token::authority = startup)]
    pub startup_tokens: Account<'info, TokenAccount>,
    #[account(address = campaign.mint)]
    pub mint: Account<'info, Mint>,
    pub token_program: Program<'info, Token>,
}

#[derive(Accounts)]
pub struct CancelUnfunded<'info> {
    pub startup: Signer<'info>,
    #[account(mut, seeds = [b"campaign", campaign.startup.as_ref(), &campaign.id.to_le_bytes()], bump = campaign.bump, has_one = startup @ GrowthError::Unauthorized)]
    pub campaign: Account<'info, Campaign>,
}

#[derive(Accounts)]
pub struct RecoverUnsolicited<'info> {
    pub startup: Signer<'info>,
    #[account(mut, seeds = [b"campaign", campaign.startup.as_ref(), &campaign.id.to_le_bytes()], bump = campaign.bump, has_one = startup @ GrowthError::Unauthorized)]
    pub campaign: Account<'info, Campaign>,
    #[account(mut, address = campaign.vault, associated_token::mint = mint, associated_token::authority = campaign)]
    pub vault: Account<'info, TokenAccount>,
    #[account(address = campaign.startup)]
    /// CHECK: campaign stores the only permitted recovery destination.
    pub startup_wallet: UncheckedAccount<'info>,
    #[account(mut, token::mint = mint, token::authority = startup_wallet)]
    pub startup_tokens: Account<'info, TokenAccount>,
    #[account(address = campaign.mint)]
    pub mint: Account<'info, Mint>,
    pub token_program: Program<'info, Token>,
}

pub struct SettleAccounts<'a, 'info> {
    pub campaign: &'a mut Account<'info, Campaign>,
    pub vault: &'a mut Account<'info, TokenAccount>,
    pub creator_tokens: &'a Account<'info, TokenAccount>,
    pub startup_tokens: &'a Account<'info, TokenAccount>,
    pub token_program: &'a Program<'info, Token>,
}

#[account]
#[derive(InitSpace)]
pub struct GlobalConfig {
    pub admin: Pubkey,
    pub resolver: Pubkey,
    pub mint: Pubkey,
    pub token_program: Pubkey,
    pub paused: bool,
    pub version: u8,
    pub bump: u8,
}

#[account]
#[derive(InitSpace)]
pub struct StartupProfile {
    pub authority: Pubkey,
    pub metadata_hash: [u8; 32],
    pub bump: u8,
}

#[account]
#[derive(InitSpace)]
pub struct CreatorProfile {
    pub authority: Pubkey,
    pub metadata_hash: [u8; 32],
    pub bump: u8,
}

#[account]
#[derive(InitSpace)]
pub struct Proposal {
    pub campaign: Pubkey,
    pub creator: Pubkey,
    pub proposal_hash: [u8; 32],
    pub selected: bool,
    pub bump: u8,
}

#[account]
#[derive(InitSpace)]
pub struct Campaign {
    pub startup: Pubkey,
    pub creator: Pubkey,
    pub mint: Pubkey,
    pub vault: Pubkey,
    pub id: u64,
    pub terms_hash: [u8; 32],
    pub settlement_policy_hash: [u8; 32],
    pub creator_accepted_terms_hash: [u8; 32],
    pub creator_accepted_at: i64,
    pub creator_accepted: bool,
    pub brief_reference_hash: [u8; 32],
    pub budget: u64,
    pub funded: u64,
    pub released: u64,
    pub refunded: u64,
    pub unaccounted_tokens: u64,
    pub deadline: i64,
    pub review_seconds: i64,
    pub submitted_at: i64,
    pub evidence_url_hash: [u8; 32],
    pub evidence_content_hash: [u8; 32],
    pub decision_hash: [u8; 32],
    pub dispute_reason_hash: [u8; 32],
    pub decision_at: i64,
    pub state: CampaignState,
    pub surplus_recovered: bool,
    pub bump: u8,
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, PartialEq, Eq, InitSpace)]
pub enum CampaignState {
    Open,
    Selected,
    Cancelled,
    Funded,
    Submitted,
    Disputed,
    Paid,
    Refunded,
    ResolvedPaid,
    ResolvedRefund,
    ResolvedSplit,
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, PartialEq, Eq, InitSpace)]
pub enum DisputeOutcome {
    ReleaseToCreator,
    RefundToStartup,
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, PartialEq, Eq)]
pub enum SettlementKind {
    Accepted,
    ResolvedPaid,
    ResolvedRefund,
    ExpiredRefund,
    ResolvedSplit,
}

#[event]
pub struct ConfigInitialized {
    pub version: u8,
    pub admin: Pubkey,
    pub resolver: Pubkey,
    pub mint: Pubkey,
}
#[event]
pub struct PauseChanged {
    pub paused: bool,
    pub authority: Pubkey,
}
#[event]
pub struct ResolverChanged {
    pub resolver: Pubkey,
    pub authority: Pubkey,
}
#[event]
pub struct AdminChanged {
    pub admin: Pubkey,
    pub authority: Pubkey,
}
#[event]
pub struct ProfileCreated {
    pub authority: Pubkey,
    pub creator: bool,
}
#[event]
pub struct CampaignCreated {
    pub campaign: Pubkey,
    pub startup: Pubkey,
    pub campaign_id: u64,
    pub mint: Pubkey,
    pub budget: u64,
    pub terms_hash: [u8; 32],
}
#[event]
pub struct ProposalSubmitted {
    pub campaign: Pubkey,
    pub creator: Pubkey,
    pub proposal_hash: [u8; 32],
}
#[event]
pub struct CreatorSelected {
    pub campaign: Pubkey,
    pub startup: Pubkey,
    pub creator: Pubkey,
}
#[event]
pub struct TermsAccepted {
    pub campaign: Pubkey,
    pub creator: Pubkey,
    pub terms_hash: [u8; 32],
    pub settlement_policy_hash: [u8; 32],
    pub accepted_at: i64,
}
#[event]
pub struct CampaignFunded {
    pub campaign: Pubkey,
    pub startup: Pubkey,
    pub amount: u64,
    pub vault: Pubkey,
}
#[event]
pub struct EvidenceSubmitted {
    pub campaign: Pubkey,
    pub creator: Pubkey,
    pub evidence_url_hash: [u8; 32],
    pub evidence_content_hash: [u8; 32],
    pub submitted_at: i64,
}
#[event]
pub struct SubmissionDisputed {
    pub campaign: Pubkey,
    pub startup: Pubkey,
    pub reason_hash: [u8; 32],
    pub at: i64,
}
#[event]
pub struct ReviewEscalated {
    pub campaign: Pubkey,
    pub resolver: Pubkey,
    pub at: i64,
}
#[event]
pub struct CampaignSettled {
    pub campaign: Pubkey,
    pub kind: SettlementKind,
    pub amount: u64,
    pub creator_amount: u64,
    pub startup_amount: u64,
    pub creator: Pubkey,
    pub startup: Pubkey,
    pub at: i64,
    pub decision_hash: [u8; 32],
}
#[event]
pub struct CampaignCancelled {
    pub campaign: Pubkey,
    pub startup: Pubkey,
    pub at: i64,
}
#[event]
pub struct UnsolicitedTokensRecovered {
    pub campaign: Pubkey,
    pub startup: Pubkey,
    pub amount: u64,
}

#[error_code]
pub enum GrowthError {
    #[msg("Campaign or settlement amount is invalid.")]
    InvalidAmount,
    #[msg("The configured mint is invalid or unsupported.")]
    InvalidMint,
    #[msg("The requested state transition is not allowed.")]
    InvalidState,
    #[msg("The signer is not authorized for this action.")]
    Unauthorized,
    #[msg("The configured authority is invalid.")]
    InvalidAuthority,
    #[msg("Campaign deadline must be in the future.")]
    InvalidDeadline,
    #[msg("Review period is outside the supported range.")]
    InvalidReviewPeriod,
    #[msg("New campaigns and funding are paused.")]
    Paused,
    #[msg("The proposal does not belong to this campaign.")]
    InvalidProposal,
    #[msg("Campaign deadline has passed.")]
    DeadlinePassed,
    #[msg("The review period has passed.")]
    ReviewPeriodPassed,
    #[msg("The review period is still active.")]
    ReviewPeriodActive,
    #[msg("Campaign deadline has not passed.")]
    DeadlineActive,
    #[msg("Dispute fallback window is still active.")]
    FallbackNotReady,
    #[msg("Creator must accept the immutable campaign and settlement terms before funding.")]
    TermsNotAccepted,
    #[msg("The settlement policy commitment is not supported by this program version.")]
    InvalidPolicy,
    #[msg("Token balance delta or campaign accounting does not match.")]
    Accounting,
}
