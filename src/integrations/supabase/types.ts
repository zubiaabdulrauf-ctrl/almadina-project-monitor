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
    PostgrestVersion: "14.18"
  }
  public: {
    Tables: {
      audit_logs: {
        Row: {
          action: string
          actor_id: string | null
          actor_name: string | null
          created_at: string
          details: Json | null
          entity_id: string | null
          entity_type: string
          id: string
          is_financial: boolean
          project_id: string | null
          summary_ar: string
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_id?: string | null
          actor_name?: string | null
          created_at?: string
          details?: Json | null
          entity_id?: string | null
          entity_type: string
          id?: string
          is_financial?: boolean
          project_id?: string | null
          summary_ar: string
        }
        Update: {
          action?: string
          actor_id?: string | null
          actor_name?: string | null
          created_at?: string
          details?: Json | null
          entity_id?: string | null
          entity_type?: string
          id?: string
          is_financial?: boolean
          project_id?: string | null
          summary_ar?: string
        }
        Relationships: [
          {
            foreignKeyName: "audit_logs_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      financial_commitments: {
        Row: {
          amount: number
          approval_date: string
          approval_reference: string
          attachment_name: string | null
          attachment_path: string | null
          created_at: string
          created_by: string | null
          currency: string
          description: string
          id: string
          invoiced_amount: number
          notes: string | null
          project_id: string
          quotation_id: string | null
          status: string
          supplier_name: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          amount: number
          approval_date: string
          approval_reference: string
          attachment_name?: string | null
          attachment_path?: string | null
          created_at?: string
          created_by?: string | null
          currency?: string
          description: string
          id?: string
          invoiced_amount?: number
          notes?: string | null
          project_id: string
          quotation_id?: string | null
          status?: string
          supplier_name: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          amount?: number
          approval_date?: string
          approval_reference?: string
          attachment_name?: string | null
          attachment_path?: string | null
          created_at?: string
          created_by?: string | null
          currency?: string
          description?: string
          id?: string
          invoiced_amount?: number
          notes?: string | null
          project_id?: string
          quotation_id?: string | null
          status?: string
          supplier_name?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "financial_commitments_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "financial_commitments_quotation_id_fkey"
            columns: ["quotation_id"]
            isOneToOne: false
            referencedRelation: "supplier_quotations"
            referencedColumns: ["id"]
          },
        ]
      }
      financial_forecasts: {
        Row: {
          as_of_date: string
          created_at: string
          created_by: string | null
          currency: string
          estimated_remaining_amount: number
          id: string
          notes: string | null
          project_id: string
        }
        ComputedFields: never
        Insert: {
          as_of_date?: string
          created_at?: string
          created_by?: string | null
          currency?: string
          estimated_remaining_amount: number
          id?: string
          notes?: string | null
          project_id: string
        }
        Update: {
          as_of_date?: string
          created_at?: string
          created_by?: string | null
          currency?: string
          estimated_remaining_amount?: number
          id?: string
          notes?: string | null
          project_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "financial_forecasts_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      financial_payments: {
        Row: {
          amount: number
          attachment_name: string | null
          attachment_path: string | null
          commitment_id: string | null
          created_at: string
          created_by: string | null
          currency: string
          description: string | null
          id: string
          invoice_reference: string | null
          payment_date: string
          payment_reference: string
          project_id: string
          supplier_name: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          amount: number
          attachment_name?: string | null
          attachment_path?: string | null
          commitment_id?: string | null
          created_at?: string
          created_by?: string | null
          currency?: string
          description?: string | null
          id?: string
          invoice_reference?: string | null
          payment_date: string
          payment_reference: string
          project_id: string
          supplier_name: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          amount?: number
          attachment_name?: string | null
          attachment_path?: string | null
          commitment_id?: string | null
          created_at?: string
          created_by?: string | null
          currency?: string
          description?: string | null
          id?: string
          invoice_reference?: string | null
          payment_date?: string
          payment_reference?: string
          project_id?: string
          supplier_name?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "financial_payments_commitment_id_fkey"
            columns: ["commitment_id"]
            isOneToOne: false
            referencedRelation: "financial_commitments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "financial_payments_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          created_at: string
          email: string
          full_name: string
          id: string
          is_active: boolean
          job_title: string | null
          phone: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email: string
          full_name?: string
          id: string
          is_active?: boolean
          job_title?: string | null
          phone?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          email?: string
          full_name?: string
          id?: string
          is_active?: boolean
          job_title?: string | null
          phone?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      progress_updates: {
        Row: {
          blockers_or_delays: string | null
          created_at: string
          created_by: string | null
          created_by_name: string | null
          delay_reason: string | null
          description: string
          id: string
          milestone_id: string | null
          next_planned_activity: string | null
          period_type: string
          progress_percent: number | null
          project_id: string
          review_notes: string | null
          review_status: string
          reviewed_at: string | null
          reviewed_by: string | null
          source: string
          source_details: string | null
          update_date: string
        }
        ComputedFields: never
        Insert: {
          blockers_or_delays?: string | null
          created_at?: string
          created_by?: string | null
          created_by_name?: string | null
          delay_reason?: string | null
          description: string
          id?: string
          milestone_id?: string | null
          next_planned_activity?: string | null
          period_type?: string
          progress_percent?: number | null
          project_id: string
          review_notes?: string | null
          review_status?: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          source?: string
          source_details?: string | null
          update_date?: string
        }
        Update: {
          blockers_or_delays?: string | null
          created_at?: string
          created_by?: string | null
          created_by_name?: string | null
          delay_reason?: string | null
          description?: string
          id?: string
          milestone_id?: string | null
          next_planned_activity?: string | null
          period_type?: string
          progress_percent?: number | null
          project_id?: string
          review_notes?: string | null
          review_status?: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          source?: string
          source_details?: string | null
          update_date?: string
        }
        Relationships: [
          {
            foreignKeyName: "progress_updates_milestone_id_fkey"
            columns: ["milestone_id"]
            isOneToOne: false
            referencedRelation: "project_milestones"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "progress_updates_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      project_assignments: {
        Row: {
          assigned_by: string | null
          created_at: string
          id: string
          is_primary: boolean
          project_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          assigned_by?: string | null
          created_at?: string
          id?: string
          is_primary?: boolean
          project_id: string
          user_id: string
        }
        Update: {
          assigned_by?: string | null
          created_at?: string
          id?: string
          is_primary?: boolean
          project_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "project_assignments_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_assignments_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      project_attachments: {
        Row: {
          caption: string | null
          category: string
          created_at: string
          file_name: string
          file_path: string
          file_size: number | null
          id: string
          milestone_id: string | null
          mime_type: string | null
          project_id: string
          update_id: string | null
          uploaded_by: string | null
          uploaded_by_name: string | null
        }
        ComputedFields: never
        Insert: {
          caption?: string | null
          category?: string
          created_at?: string
          file_name: string
          file_path: string
          file_size?: number | null
          id?: string
          milestone_id?: string | null
          mime_type?: string | null
          project_id: string
          update_id?: string | null
          uploaded_by?: string | null
          uploaded_by_name?: string | null
        }
        Update: {
          caption?: string | null
          category?: string
          created_at?: string
          file_name?: string
          file_path?: string
          file_size?: number | null
          id?: string
          milestone_id?: string | null
          mime_type?: string | null
          project_id?: string
          update_id?: string | null
          uploaded_by?: string | null
          uploaded_by_name?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "project_attachments_milestone_id_fkey"
            columns: ["milestone_id"]
            isOneToOne: false
            referencedRelation: "project_milestones"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_attachments_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_attachments_update_id_fkey"
            columns: ["update_id"]
            isOneToOne: false
            referencedRelation: "progress_updates"
            referencedColumns: ["id"]
          },
        ]
      }
      project_comments: {
        Row: {
          author_id: string | null
          author_name: string | null
          body: string
          created_at: string
          id: string
          project_id: string
        }
        ComputedFields: never
        Insert: {
          author_id?: string | null
          author_name?: string | null
          body: string
          created_at?: string
          id?: string
          project_id: string
        }
        Update: {
          author_id?: string | null
          author_name?: string | null
          body?: string
          created_at?: string
          id?: string
          project_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "project_comments_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      project_financial_notes: {
        Row: {
          project_id: string
          tenders_notes: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          project_id: string
          tenders_notes?: string | null
          updated_at?: string
        }
        Update: {
          project_id?: string
          tenders_notes?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "project_financial_notes_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: true
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      project_issues: {
        Row: {
          created_at: string
          created_by: string | null
          description: string | null
          due_date: string | null
          id: string
          kind: string
          owner_name: string | null
          project_id: string
          requires_management_decision: boolean
          resolution_notes: string | null
          resolution_status: string
          severity: string
          title: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          description?: string | null
          due_date?: string | null
          id?: string
          kind?: string
          owner_name?: string | null
          project_id: string
          requires_management_decision?: boolean
          resolution_notes?: string | null
          resolution_status?: string
          severity?: string
          title: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          description?: string | null
          due_date?: string | null
          id?: string
          kind?: string
          owner_name?: string | null
          project_id?: string
          requires_management_decision?: boolean
          resolution_notes?: string | null
          resolution_status?: string
          severity?: string
          title?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "project_issues_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      project_milestones: {
        Row: {
          actual_end: string | null
          actual_start: string | null
          completion_percent: number | null
          created_at: string
          created_by: string | null
          description: string | null
          id: string
          owner_name: string | null
          planned_end: string | null
          planned_start: string | null
          project_id: string
          sort_order: number
          status: string
          title: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          actual_end?: string | null
          actual_start?: string | null
          completion_percent?: number | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          owner_name?: string | null
          planned_end?: string | null
          planned_start?: string | null
          project_id: string
          sort_order?: number
          status?: string
          title: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          actual_end?: string | null
          actual_start?: string | null
          completion_percent?: number | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          owner_name?: string | null
          planned_end?: string | null
          planned_start?: string | null
          project_id?: string
          sort_order?: number
          status?: string
          title?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "project_milestones_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      projects: {
        Row: {
          code: string | null
          created_at: string
          created_by: string | null
          current_activities: string | null
          description: string | null
          id: string
          is_archived: boolean
          location: string | null
          name_ar: string
          name_en: string | null
          next_stages: string | null
          progress_percent: number | null
          project_type: string
          responsible_engineer_id: string | null
          responsible_engineer_name: string | null
          status: string
          target_completion_date: string | null
          target_completion_precision: string
          tenders_notes: string | null
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          code?: string | null
          created_at?: string
          created_by?: string | null
          current_activities?: string | null
          description?: string | null
          id?: string
          is_archived?: boolean
          location?: string | null
          name_ar: string
          name_en?: string | null
          next_stages?: string | null
          progress_percent?: number | null
          project_type?: string
          responsible_engineer_id?: string | null
          responsible_engineer_name?: string | null
          status?: string
          target_completion_date?: string | null
          target_completion_precision?: string
          tenders_notes?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          code?: string | null
          created_at?: string
          created_by?: string | null
          current_activities?: string | null
          description?: string | null
          id?: string
          is_archived?: boolean
          location?: string | null
          name_ar?: string
          name_en?: string | null
          next_stages?: string | null
          progress_percent?: number | null
          project_type?: string
          responsible_engineer_id?: string | null
          responsible_engineer_name?: string | null
          status?: string
          target_completion_date?: string | null
          target_completion_precision?: string
          tenders_notes?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "projects_responsible_engineer_id_fkey"
            columns: ["responsible_engineer_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      supplier_quotations: {
        Row: {
          amount: number
          attachment_name: string | null
          attachment_path: string | null
          created_at: string
          created_by: string | null
          currency: string
          id: string
          notes: string | null
          project_id: string
          quotation_date: string
          reference_number: string
          status: string
          supplier_name: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          amount: number
          attachment_name?: string | null
          attachment_path?: string | null
          created_at?: string
          created_by?: string | null
          currency?: string
          id?: string
          notes?: string | null
          project_id: string
          quotation_date: string
          reference_number: string
          status?: string
          supplier_name: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          amount?: number
          attachment_name?: string | null
          attachment_path?: string | null
          created_at?: string
          created_by?: string | null
          currency?: string
          id?: string
          notes?: string | null
          project_id?: string
          quotation_date?: string
          reference_number?: string
          status?: string
          supplier_name?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "supplier_quotations_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      user_invitations: {
        Row: {
          accepted_at: string | null
          assigned_project_ids: string[]
          created_at: string
          email: string
          full_name: string | null
          id: string
          invited_by: string | null
          notes: string | null
          role: Database["public"]["Enums"]["app_role"]
          status: string
        }
        ComputedFields: never
        Insert: {
          accepted_at?: string | null
          assigned_project_ids?: string[]
          created_at?: string
          email: string
          full_name?: string | null
          id?: string
          invited_by?: string | null
          notes?: string | null
          role: Database["public"]["Enums"]["app_role"]
          status?: string
        }
        Update: {
          accepted_at?: string | null
          assigned_project_ids?: string[]
          created_at?: string
          email?: string
          full_name?: string | null
          id?: string
          invited_by?: string | null
          notes?: string | null
          role?: Database["public"]["Enums"]["app_role"]
          status?: string
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          assigned_by: string | null
          created_at: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          assigned_by?: string | null
          created_at?: string
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          assigned_by?: string | null
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      can_access_financials: { Args: { _user_id: string }; Returns: boolean }
      can_edit_engineering: {
        Args: { _project_id: string; _user_id: string }
        Returns: boolean
      }
      can_read_financials: { Args: { _user_id: string }; Returns: boolean }
      can_view_engineering_details: {
        Args: { _project_id: string; _user_id: string }
        Returns: boolean
      }
      can_write_financials: { Args: { _user_id: string }; Returns: boolean }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      is_assigned_engineer: {
        Args: { _project_id: string; _user_id: string }
        Returns: boolean
      }
      is_financial_attachment_path: {
        Args: { _path: string }
        Returns: boolean
      }
      is_internal_user: { Args: { _user_id: string }; Returns: boolean }
      try_parse_uuid: { Args: { val: string }; Returns: string }
    }
    Enums: {
      app_role: "management" | "finance" | "engineer"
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
      app_role: ["management", "finance", "engineer"],
    },
  },
} as const
