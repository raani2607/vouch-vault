export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "17.1"
  }
  public: {
    Tables: {
      creator_profiles: {
        Row: {
          content_categories: string[]
          created_at: string
          description: string
          display_name: string
          id: string
          owner_wallet: string
          payout_wallet: string
          portfolio_references: Json
          social_handles: Json
          updated_at: string
          verification_status: Database["public"]["Enums"]["growth_verification_status"]
        }
        Insert: {
          content_categories?: string[]
          created_at?: string
          description?: string
          display_name: string
          id?: string
          owner_wallet: string
          payout_wallet: string
          portfolio_references?: Json
          social_handles?: Json
          updated_at?: string
          verification_status?: Database["public"]["Enums"]["growth_verification_status"]
        }
        Update: {
          content_categories?: string[]
          created_at?: string
          description?: string
          display_name?: string
          id?: string
          owner_wallet?: string
          payout_wallet?: string
          portfolio_references?: Json
          social_handles?: Json
          updated_at?: string
          verification_status?: Database["public"]["Enums"]["growth_verification_status"]
        }
        Relationships: [
          {
            foreignKeyName: "creator_profiles_owner_wallet_fkey"
            columns: ["owner_wallet"]
            isOneToOne: true
            referencedRelation: "wallet_identities"
            referencedColumns: ["wallet"]
          },
        ]
      }
      growth_auth_rate_limits: {
        Row: {
          hit_count: number
          rate_key: string
          window_started_at: string
        }
        Insert: {
          hit_count: number
          rate_key: string
          window_started_at: string
        }
        Update: {
          hit_count?: number
          rate_key?: string
          window_started_at?: string
        }
        Relationships: []
      }
      growth_campaign_reports: {
        Row: {
          campaign_pda: string
          evidence_references: string[]
          generated_at: string
          id: string
          on_chain_state_snapshot: Json
          settlement_refund_information: Json
          transaction_signatures: string[]
        }
        Insert: {
          campaign_pda: string
          evidence_references?: string[]
          generated_at?: string
          id?: string
          on_chain_state_snapshot: Json
          settlement_refund_information?: Json
          transaction_signatures?: string[]
        }
        Update: {
          campaign_pda?: string
          evidence_references?: string[]
          generated_at?: string
          id?: string
          on_chain_state_snapshot?: Json
          settlement_refund_information?: Json
          transaction_signatures?: string[]
        }
        Relationships: [
          {
            foreignKeyName: "growth_campaign_reports_campaign_pda_fkey"
            columns: ["campaign_pda"]
            isOneToOne: false
            referencedRelation: "growth_campaigns"
            referencedColumns: ["campaign_pda"]
          },
        ]
      }
      growth_campaigns: {
        Row: {
          campaign_pda: string | null
          created_at: string
          deliverable_specification: Json
          id: string
          on_chain_status: string
          private_brief: string
          public_summary: string
          public_terms: string
          publication_status: string
          selected_creator_wallet: string | null
          settlement_policy_hash: string
          startup_wallet: string
          terms_hash: string
          terms_version: string
          title: string
          updated_at: string
          visibility: Database["public"]["Enums"]["growth_visibility"]
        }
        Insert: {
          campaign_pda?: string | null
          created_at?: string
          deliverable_specification?: Json
          id?: string
          on_chain_status?: string
          private_brief?: string
          public_summary?: string
          public_terms?: string
          publication_status?: string
          selected_creator_wallet?: string | null
          settlement_policy_hash: string
          startup_wallet: string
          terms_hash: string
          terms_version: string
          title: string
          updated_at?: string
          visibility?: Database["public"]["Enums"]["growth_visibility"]
        }
        Update: {
          campaign_pda?: string | null
          created_at?: string
          deliverable_specification?: Json
          id?: string
          on_chain_status?: string
          private_brief?: string
          public_summary?: string
          public_terms?: string
          publication_status?: string
          selected_creator_wallet?: string | null
          settlement_policy_hash?: string
          startup_wallet?: string
          terms_hash?: string
          terms_version?: string
          title?: string
          updated_at?: string
          visibility?: Database["public"]["Enums"]["growth_visibility"]
        }
        Relationships: [
          {
            foreignKeyName: "growth_campaigns_selected_creator_wallet_fkey"
            columns: ["selected_creator_wallet"]
            isOneToOne: false
            referencedRelation: "wallet_identities"
            referencedColumns: ["wallet"]
          },
          {
            foreignKeyName: "growth_campaigns_startup_wallet_fkey"
            columns: ["startup_wallet"]
            isOneToOne: false
            referencedRelation: "wallet_identities"
            referencedColumns: ["wallet"]
          },
        ]
      }
      growth_evidence: {
        Row: {
          campaign_id: string
          canonical_url: string
          content_hash: string | null
          created_at: string
          evidence_type: string
          id: string
          privacy_classification: Database["public"]["Enums"]["growth_evidence_privacy"]
          proposal_id: string | null
          provenance: Database["public"]["Enums"]["growth_evidence_provenance"]
          provenance_metadata: Json
          retrieved_at: string | null
          submitter_wallet: string
          verification_status: string
        }
        Insert: {
          campaign_id: string
          canonical_url: string
          content_hash?: string | null
          created_at?: string
          evidence_type: string
          id?: string
          privacy_classification?: Database["public"]["Enums"]["growth_evidence_privacy"]
          proposal_id?: string | null
          provenance?: Database["public"]["Enums"]["growth_evidence_provenance"]
          provenance_metadata?: Json
          retrieved_at?: string | null
          submitter_wallet: string
          verification_status?: string
        }
        Update: {
          campaign_id?: string
          canonical_url?: string
          content_hash?: string | null
          created_at?: string
          evidence_type?: string
          id?: string
          privacy_classification?: Database["public"]["Enums"]["growth_evidence_privacy"]
          proposal_id?: string | null
          provenance?: Database["public"]["Enums"]["growth_evidence_provenance"]
          provenance_metadata?: Json
          retrieved_at?: string | null
          submitter_wallet?: string
          verification_status?: string
        }
        Relationships: [
          {
            foreignKeyName: "growth_evidence_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "growth_campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "growth_evidence_proposal_id_fkey"
            columns: ["proposal_id"]
            isOneToOne: false
            referencedRelation: "growth_proposals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "growth_evidence_submitter_wallet_fkey"
            columns: ["submitter_wallet"]
            isOneToOne: false
            referencedRelation: "wallet_identities"
            referencedColumns: ["wallet"]
          },
        ]
      }
      growth_proposals: {
        Row: {
          campaign_id: string
          creator_wallet: string
          id: string
          proposal_content: string
          proposed_deliverables: Json
          selection_state: string
          submitted_at: string
        }
        Insert: {
          campaign_id: string
          creator_wallet: string
          id?: string
          proposal_content: string
          proposed_deliverables?: Json
          selection_state?: string
          submitted_at?: string
        }
        Update: {
          campaign_id?: string
          creator_wallet?: string
          id?: string
          proposal_content?: string
          proposed_deliverables?: Json
          selection_state?: string
          submitted_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "growth_proposals_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "growth_campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "growth_proposals_creator_wallet_fkey"
            columns: ["creator_wallet"]
            isOneToOne: false
            referencedRelation: "wallet_identities"
            referencedColumns: ["wallet"]
          },
        ]
      }
      startup_profiles: {
        Row: {
          created_at: string
          description: string
          display_name: string
          id: string
          logo_reference: string | null
          metadata: Json
          owner_wallet: string
          updated_at: string
          verification_status: Database["public"]["Enums"]["growth_verification_status"]
          website: string | null
        }
        Insert: {
          created_at?: string
          description?: string
          display_name: string
          id?: string
          logo_reference?: string | null
          metadata?: Json
          owner_wallet: string
          updated_at?: string
          verification_status?: Database["public"]["Enums"]["growth_verification_status"]
          website?: string | null
        }
        Update: {
          created_at?: string
          description?: string
          display_name?: string
          id?: string
          logo_reference?: string | null
          metadata?: Json
          owner_wallet?: string
          updated_at?: string
          verification_status?: Database["public"]["Enums"]["growth_verification_status"]
          website?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "startup_profiles_owner_wallet_fkey"
            columns: ["owner_wallet"]
            isOneToOne: true
            referencedRelation: "wallet_identities"
            referencedColumns: ["wallet"]
          },
        ]
      }
      wallet_challenges: {
        Row: {
          cluster: string
          domain: string
          expires_at: string
          issued_at: string
          nonce_hash: string
          origin: string
          used_at: string | null
          wallet: string
        }
        Insert: {
          cluster: string
          domain: string
          expires_at: string
          issued_at: string
          nonce_hash: string
          origin: string
          used_at?: string | null
          wallet: string
        }
        Update: {
          cluster?: string
          domain?: string
          expires_at?: string
          issued_at?: string
          nonce_hash?: string
          origin?: string
          used_at?: string | null
          wallet?: string
        }
        Relationships: []
      }
      wallet_identities: {
        Row: {
          created_at: string
          expires_at: string | null
          last_seen_at: string
          revoked_at: string | null
          wallet: string
        }
        Insert: {
          created_at?: string
          expires_at?: string | null
          last_seen_at?: string
          revoked_at?: string | null
          wallet: string
        }
        Update: {
          created_at?: string
          expires_at?: string | null
          last_seen_at?: string
          revoked_at?: string | null
          wallet?: string
        }
        Relationships: []
      }
      wallet_sessions: {
        Row: {
          expires_at: string
          issued_at: string
          last_seen_at: string
          revoked_at: string | null
          session_hash: string
          wallet: string
        }
        Insert: {
          expires_at: string
          issued_at?: string
          last_seen_at?: string
          revoked_at?: string | null
          session_hash: string
          wallet: string
        }
        Update: {
          expires_at?: string
          issued_at?: string
          last_seen_at?: string
          revoked_at?: string | null
          session_hash?: string
          wallet?: string
        }
        Relationships: [
          {
            foreignKeyName: "wallet_sessions_wallet_fkey"
            columns: ["wallet"]
            isOneToOne: false
            referencedRelation: "wallet_identities"
            referencedColumns: ["wallet"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      consume_growth_rate_limit: {
        Args: { p_limit: number; p_rate_key: string; p_window_seconds: number }
        Returns: boolean
      }
    }
    Enums: {
      growth_evidence_privacy: "private" | "participants" | "public"
      growth_evidence_provenance:
        | "user_submitted_claim"
        | "third_party_report"
        | "signed_attestation"
        | "on_chain_fact"
        | "ai_interpretation"
      growth_verification_status:
        | "unverified"
        | "self_reported"
        | "verified"
        | "suspended"
      growth_visibility: "private" | "public"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      growth_evidence_privacy: ["private", "participants", "public"],
      growth_evidence_provenance: [
        "user_submitted_claim",
        "third_party_report",
        "signed_attestation",
        "on_chain_fact",
        "ai_interpretation",
      ],
      growth_verification_status: [
        "unverified",
        "self_reported",
        "verified",
        "suspended",
      ],
      growth_visibility: ["private", "public"],
    },
  },
} as const
