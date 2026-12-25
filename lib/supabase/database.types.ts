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
    PostgrestVersion: "17.2"
  }
  public: {
    Tables: {
      Book: {
        Row: {
          addedByMemberId: number | null
          author: string
          createdAt: string
          id: number
          libraryId: number
          title: string
        }
        ComputedFields: never
        Insert: {
          addedByMemberId?: number | null
          author: string
          createdAt?: string
          id?: never
          libraryId: number
          title: string
        }
        Update: {
          addedByMemberId?: number | null
          author?: string
          createdAt?: string
          id?: never
          libraryId?: number
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "Book_addedByMemberId_fkey"
            columns: ["addedByMemberId"]
            isOneToOne: false
            referencedRelation: "LibraryMember"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "Book_libraryId_fkey"
            columns: ["libraryId"]
            isOneToOne: false
            referencedRelation: "Library"
            referencedColumns: ["id"]
          },
        ]
      }
      Library: {
        Row: {
          id: number
          name: string
        }
        ComputedFields: never
        Insert: {
          id?: number
          name: string
        }
        Update: {
          id?: number
          name?: string
        }
        Relationships: []
      }
      LibraryInvite: {
        Row: {
          createdAt: string
          memberId: number
          tokenHash: string
        }
        ComputedFields: never
        Insert: {
          createdAt?: string
          memberId: number
          tokenHash: string
        }
        Update: {
          createdAt?: string
          memberId?: number
          tokenHash?: string
        }
        Relationships: [
          {
            foreignKeyName: "LibraryInvite_memberId_fkey"
            columns: ["memberId"]
            isOneToOne: true
            referencedRelation: "LibraryMember"
            referencedColumns: ["id"]
          },
        ]
      }
      LibraryMember: {
        Row: {
          id: number
          libraryId: number
          name: string
          role: Database["public"]["Enums"]["Role"]
          userId: string | null
        }
        ComputedFields: never
        Insert: {
          id?: number
          libraryId: number
          name: string
          role?: Database["public"]["Enums"]["Role"]
          userId?: string | null
        }
        Update: {
          id?: number
          libraryId?: number
          name?: string
          role?: Database["public"]["Enums"]["Role"]
          userId?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "LibraryMember_libraryId_fkey"
            columns: ["libraryId"]
            isOneToOne: false
            referencedRelation: "Library"
            referencedColumns: ["id"]
          },
        ]
      }
      ReadingProgress: {
        Row: {
          bookId: number
          currentPage: number | null
          id: number
          memberId: number
          status: Database["public"]["Enums"]["ReadingStatus"]
          updatedAt: string
        }
        ComputedFields: never
        Insert: {
          bookId: number
          currentPage?: number | null
          id?: never
          memberId: number
          status?: Database["public"]["Enums"]["ReadingStatus"]
          updatedAt?: string
        }
        Update: {
          bookId?: number
          currentPage?: number | null
          id?: never
          memberId?: number
          status?: Database["public"]["Enums"]["ReadingStatus"]
          updatedAt?: string
        }
        Relationships: [
          {
            foreignKeyName: "ReadingProgress_bookId_fkey"
            columns: ["bookId"]
            isOneToOne: false
            referencedRelation: "Book"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ReadingProgress_memberId_fkey"
            columns: ["memberId"]
            isOneToOne: false
            referencedRelation: "LibraryMember"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      _hash_member_token: { Args: { p_token: string }; Returns: string }
      _new_member_token: { Args: Record<PropertyKey, never>; Returns: string }
      add_member: {
        Args: { p_library_id: number; p_name: string }
        Returns: {
          member_id: number
          token: string
        }[]
      }
      can_view_book: { Args: { p_book_id: number }; Returns: boolean }
      clear_my_progress: { Args: { p_book_id: number }; Returns: undefined }
      create_library: { Args: { p_name: string }; Returns: number }
      get_link_preview: {
        Args: { p_token: string }
        Returns: {
          library_name: string
          member_name: string
          owner_name: string
        }[]
      }
      is_anonymous_user: { Args: { p_uid: string }; Returns: boolean }
      is_library_member: { Args: { lib: number }; Returns: boolean }
      is_library_owner: { Args: { lib: number }; Returns: boolean }
      list_members: {
        Args: { p_library_id: number }
        Returns: {
          id: number
          is_guest: boolean
          libraryId: number
          name: string
          role: Database["public"]["Enums"]["Role"]
          userId: string
        }[]
      }
      redeem_member_link: { Args: { p_token: string }; Returns: number }
      reset_member_link: { Args: { p_member_id: number }; Returns: string }
      set_my_progress: {
        Args: {
          p_book_id: number
          p_current_page?: number
          p_status: Database["public"]["Enums"]["ReadingStatus"]
        }
        Returns: undefined
      }
    }
    Enums: {
      ReadingStatus: "not_started" | "reading" | "finished"
      Role: "owner" | "member"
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
      ReadingStatus: ["not_started", "reading", "finished"],
      Role: ["owner", "member"],
    },
  },
} as const
