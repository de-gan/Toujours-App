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
      affirmation_days: {
        Row: {
          affirmation_id: string
          changed_at: string
          changed_by: string | null
          chosen_at: string
          current_id: string
          day: string
          shown: string[]
          space_id: string
        }
        ComputedFields: never
        Insert: {
          affirmation_id: string
          changed_at?: string
          changed_by?: string | null
          chosen_at?: string
          current_id: string
          day: string
          shown?: string[]
          space_id: string
        }
        Update: {
          affirmation_id?: string
          changed_at?: string
          changed_by?: string | null
          chosen_at?: string
          current_id?: string
          day?: string
          shown?: string[]
          space_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "affirmation_days_affirmation_id_fkey"
            columns: ["affirmation_id"]
            isOneToOne: false
            referencedRelation: "affirmations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "affirmation_days_current_id_fkey"
            columns: ["current_id"]
            isOneToOne: false
            referencedRelation: "affirmations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "affirmation_days_space_id_fkey"
            columns: ["space_id"]
            isOneToOne: false
            referencedRelation: "couple_spaces"
            referencedColumns: ["id"]
          },
        ]
      }
      affirmation_translations: {
        Row: {
          affirmation_id: string
          content: string
          id: string
          locale: string
        }
        ComputedFields: never
        Insert: {
          affirmation_id: string
          content: string
          id?: string
          locale: string
        }
        Update: {
          affirmation_id?: string
          content?: string
          id?: string
          locale?: string
        }
        Relationships: [
          {
            foreignKeyName: "affirmation_translations_affirmation_id_fkey"
            columns: ["affirmation_id"]
            isOneToOne: false
            referencedRelation: "affirmations"
            referencedColumns: ["id"]
          },
        ]
      }
      affirmations: {
        Row: {
          created_at: string
          created_by: string
          expires_at: string | null
          id: string
          publish_at: string
          space_id: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by: string
          expires_at?: string | null
          id?: string
          publish_at?: string
          space_id: string
          status?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string
          expires_at?: string | null
          id?: string
          publish_at?: string
          space_id?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "affirmations_space_id_fkey"
            columns: ["space_id"]
            isOneToOne: false
            referencedRelation: "couple_spaces"
            referencedColumns: ["id"]
          },
        ]
      }
      albums: {
        Row: {
          cover_media_id: string | null
          created_at: string
          created_by: string
          description: string | null
          id: string
          space_id: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          cover_media_id?: string | null
          created_at?: string
          created_by: string
          description?: string | null
          id?: string
          space_id: string
          title: string
          updated_at?: string
        }
        Update: {
          cover_media_id?: string | null
          created_at?: string
          created_by?: string
          description?: string | null
          id?: string
          space_id?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "albums_cover_media_fk"
            columns: ["cover_media_id"]
            isOneToOne: false
            referencedRelation: "media_assets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "albums_space_id_fkey"
            columns: ["space_id"]
            isOneToOne: false
            referencedRelation: "couple_spaces"
            referencedColumns: ["id"]
          },
        ]
      }
      board_items: {
        Row: {
          board_id: string
          content: NonNullable<Json>
          created_at: string
          created_by: string
          height: number
          id: string
          kind: string
          media_asset_id: string | null
          rotation: number
          space_id: string
          updated_at: string
          updated_by: string | null
          width: number
          x: number
          y: number
          z: number
        }
        ComputedFields: never
        Insert: {
          board_id: string
          content?: NonNullable<Json>
          created_at?: string
          created_by: string
          height: number
          id?: string
          kind: string
          media_asset_id?: string | null
          rotation?: number
          space_id: string
          updated_at?: string
          updated_by?: string | null
          width: number
          x: number
          y: number
          z?: number
        }
        Update: {
          board_id?: string
          content?: NonNullable<Json>
          created_at?: string
          created_by?: string
          height?: number
          id?: string
          kind?: string
          media_asset_id?: string | null
          rotation?: number
          space_id?: string
          updated_at?: string
          updated_by?: string | null
          width?: number
          x?: number
          y?: number
          z?: number
        }
        Relationships: [
          {
            foreignKeyName: "board_items_board_id_fkey"
            columns: ["board_id"]
            isOneToOne: false
            referencedRelation: "boards"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "board_items_media_asset_id_fkey"
            columns: ["media_asset_id"]
            isOneToOne: false
            referencedRelation: "media_assets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "board_items_space_id_fkey"
            columns: ["space_id"]
            isOneToOne: false
            referencedRelation: "couple_spaces"
            referencedColumns: ["id"]
          },
        ]
      }
      boards: {
        Row: {
          background: string
          created_at: string
          created_by: string
          id: string
          space_id: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          background?: string
          created_at?: string
          created_by: string
          id?: string
          space_id: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          background?: string
          created_at?: string
          created_by?: string
          id?: string
          space_id?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "boards_space_id_fkey"
            columns: ["space_id"]
            isOneToOne: true
            referencedRelation: "couple_spaces"
            referencedColumns: ["id"]
          },
        ]
      }
      bucket_list_items: {
        Row: {
          category: string | null
          completed_at: string | null
          created_at: string
          created_by: string
          description: string | null
          id: string
          media_asset_id: string | null
          space_id: string
          status: string
          target_date: string | null
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          category?: string | null
          completed_at?: string | null
          created_at?: string
          created_by: string
          description?: string | null
          id?: string
          media_asset_id?: string | null
          space_id: string
          status?: string
          target_date?: string | null
          title: string
          updated_at?: string
        }
        Update: {
          category?: string | null
          completed_at?: string | null
          created_at?: string
          created_by?: string
          description?: string | null
          id?: string
          media_asset_id?: string | null
          space_id?: string
          status?: string
          target_date?: string | null
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "bucket_list_items_media_asset_id_fkey"
            columns: ["media_asset_id"]
            isOneToOne: false
            referencedRelation: "media_assets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bucket_list_items_space_id_fkey"
            columns: ["space_id"]
            isOneToOne: false
            referencedRelation: "couple_spaces"
            referencedColumns: ["id"]
          },
        ]
      }
      connection_activities: {
        Row: {
          active: boolean
          created_at: string
          id: string
          kind: string
          option_a_en: string | null
          option_a_fr: string | null
          option_b_en: string | null
          option_b_fr: string | null
          prompt_en: string
          prompt_fr: string
          response: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          created_at?: string
          id?: string
          kind: string
          option_a_en?: string | null
          option_a_fr?: string | null
          option_b_en?: string | null
          option_b_fr?: string | null
          prompt_en: string
          prompt_fr: string
          response: string
        }
        Update: {
          active?: boolean
          created_at?: string
          id?: string
          kind?: string
          option_a_en?: string | null
          option_a_fr?: string | null
          option_b_en?: string | null
          option_b_fr?: string | null
          prompt_en?: string
          prompt_fr?: string
          response?: string
        }
        Relationships: []
      }
      connection_days: {
        Row: {
          activity_id: string
          chosen_at: string
          day: string
          space_id: string
        }
        ComputedFields: never
        Insert: {
          activity_id: string
          chosen_at?: string
          day: string
          space_id: string
        }
        Update: {
          activity_id?: string
          chosen_at?: string
          day?: string
          space_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "connection_days_activity_id_fkey"
            columns: ["activity_id"]
            isOneToOne: false
            referencedRelation: "connection_activities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "connection_days_space_id_fkey"
            columns: ["space_id"]
            isOneToOne: false
            referencedRelation: "couple_spaces"
            referencedColumns: ["id"]
          },
        ]
      }
      connection_responses: {
        Row: {
          answer: string | null
          choice: number | null
          created_at: string
          day: string
          done_at: string | null
          space_id: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          answer?: string | null
          choice?: number | null
          created_at?: string
          day: string
          done_at?: string | null
          space_id: string
          updated_at?: string
          user_id: string
        }
        Update: {
          answer?: string | null
          choice?: number | null
          created_at?: string
          day?: string
          done_at?: string | null
          space_id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "connection_responses_space_id_day_fkey"
            columns: ["space_id", "day"]
            isOneToOne: false
            referencedRelation: "connection_days"
            referencedColumns: ["space_id", "day"]
          },
        ]
      }
      conversation_cards: {
        Row: {
          active: boolean
          category: string
          created_at: string
          id: string
          prompt_en: string
          prompt_fr: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          category: string
          created_at?: string
          id?: string
          prompt_en: string
          prompt_fr: string
        }
        Update: {
          active?: boolean
          category?: string
          created_at?: string
          id?: string
          prompt_en?: string
          prompt_fr?: string
        }
        Relationships: []
      }
      conversation_draws: {
        Row: {
          card_id: string
          last_drawn_at: string
          space_id: string
          times: number
        }
        ComputedFields: never
        Insert: {
          card_id: string
          last_drawn_at?: string
          space_id: string
          times?: number
        }
        Update: {
          card_id?: string
          last_drawn_at?: string
          space_id?: string
          times?: number
        }
        Relationships: [
          {
            foreignKeyName: "conversation_draws_card_id_fkey"
            columns: ["card_id"]
            isOneToOne: false
            referencedRelation: "conversation_cards"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "conversation_draws_space_id_fkey"
            columns: ["space_id"]
            isOneToOne: false
            referencedRelation: "couple_spaces"
            referencedColumns: ["id"]
          },
        ]
      }
      conversation_favourites: {
        Row: {
          card_id: string
          saved_at: string
          saved_by: string | null
          space_id: string
        }
        ComputedFields: never
        Insert: {
          card_id: string
          saved_at?: string
          saved_by?: string | null
          space_id: string
        }
        Update: {
          card_id?: string
          saved_at?: string
          saved_by?: string | null
          space_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "conversation_favourites_card_id_fkey"
            columns: ["card_id"]
            isOneToOne: false
            referencedRelation: "conversation_cards"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "conversation_favourites_space_id_fkey"
            columns: ["space_id"]
            isOneToOne: false
            referencedRelation: "couple_spaces"
            referencedColumns: ["id"]
          },
        ]
      }
      conversation_tables: {
        Row: {
          card_id: string | null
          category: string | null
          drawn_at: string | null
          drawn_by: string | null
          flipped: boolean
          flipped_at: string | null
          space_id: string
        }
        ComputedFields: never
        Insert: {
          card_id?: string | null
          category?: string | null
          drawn_at?: string | null
          drawn_by?: string | null
          flipped?: boolean
          flipped_at?: string | null
          space_id: string
        }
        Update: {
          card_id?: string | null
          category?: string | null
          drawn_at?: string | null
          drawn_by?: string | null
          flipped?: boolean
          flipped_at?: string | null
          space_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "conversation_tables_card_id_fkey"
            columns: ["card_id"]
            isOneToOne: false
            referencedRelation: "conversation_cards"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "conversation_tables_space_id_fkey"
            columns: ["space_id"]
            isOneToOne: true
            referencedRelation: "couple_spaces"
            referencedColumns: ["id"]
          },
        ]
      }
      couple_spaces: {
        Row: {
          created_at: string
          created_by: string
          day_timezone: string
          distance_unit: string
          id: string
          name: string
          together_since: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by: string
          day_timezone?: string
          distance_unit?: string
          id?: string
          name?: string
          together_since?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string
          day_timezone?: string
          distance_unit?: string
          id?: string
          name?: string
          together_since?: string | null
        }
        Relationships: []
      }
      event_translations: {
        Row: {
          description: string | null
          event_id: string
          id: string
          locale: string
          title: string
        }
        ComputedFields: never
        Insert: {
          description?: string | null
          event_id: string
          id?: string
          locale: string
          title: string
        }
        Update: {
          description?: string | null
          event_id?: string
          id?: string
          locale?: string
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "event_translations_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
        ]
      }
      events: {
        Row: {
          accent: string | null
          cover_media_id: string | null
          created_at: string
          created_by: string
          description: string | null
          end_at: string | null
          event_type: string
          icon: string | null
          id: string
          is_main: boolean
          location: string | null
          publish_at: string
          repeats_yearly: boolean
          show_countdown: boolean
          space_id: string
          start_at: string
          status: string
          timezone: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          accent?: string | null
          cover_media_id?: string | null
          created_at?: string
          created_by: string
          description?: string | null
          end_at?: string | null
          event_type: string
          icon?: string | null
          id?: string
          is_main?: boolean
          location?: string | null
          publish_at?: string
          repeats_yearly?: boolean
          show_countdown?: boolean
          space_id: string
          start_at: string
          status?: string
          timezone?: string
          title: string
          updated_at?: string
        }
        Update: {
          accent?: string | null
          cover_media_id?: string | null
          created_at?: string
          created_by?: string
          description?: string | null
          end_at?: string | null
          event_type?: string
          icon?: string | null
          id?: string
          is_main?: boolean
          location?: string | null
          publish_at?: string
          repeats_yearly?: boolean
          show_countdown?: boolean
          space_id?: string
          start_at?: string
          status?: string
          timezone?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "events_cover_media_id_fkey"
            columns: ["cover_media_id"]
            isOneToOne: false
            referencedRelation: "media_assets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "events_space_id_fkey"
            columns: ["space_id"]
            isOneToOne: false
            referencedRelation: "couple_spaces"
            referencedColumns: ["id"]
          },
        ]
      }
      game_clue_answers: {
        Row: {
          answer_hash: string
          clue_id: string
        }
        ComputedFields: never
        Insert: {
          answer_hash: string
          clue_id: string
        }
        Update: {
          answer_hash?: string
          clue_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "game_clue_answers_clue_id_fkey"
            columns: ["clue_id"]
            isOneToOne: true
            referencedRelation: "game_clues"
            referencedColumns: ["id"]
          },
        ]
      }
      game_clues: {
        Row: {
          clue_number: number
          clue_text: string
          created_at: string
          game_id: string
          id: string
          unlock_at: string | null
        }
        ComputedFields: never
        Insert: {
          clue_number: number
          clue_text: string
          created_at?: string
          game_id: string
          id?: string
          unlock_at?: string | null
        }
        Update: {
          clue_number?: number
          clue_text?: string
          created_at?: string
          game_id?: string
          id?: string
          unlock_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "game_clues_game_id_fkey"
            columns: ["game_id"]
            isOneToOne: false
            referencedRelation: "games"
            referencedColumns: ["id"]
          },
        ]
      }
      game_progress: {
        Row: {
          completed_at: string | null
          current_clue: number
          game_id: string
          id: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          completed_at?: string | null
          current_clue?: number
          game_id: string
          id?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          completed_at?: string | null
          current_clue?: number
          game_id?: string
          id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "game_progress_game_id_fkey"
            columns: ["game_id"]
            isOneToOne: false
            referencedRelation: "games"
            referencedColumns: ["id"]
          },
        ]
      }
      games: {
        Row: {
          created_at: string
          id: string
          instructions: string | null
          status: string
          surprise_id: string
          title: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          instructions?: string | null
          status?: string
          surprise_id: string
          title: string
        }
        Update: {
          created_at?: string
          id?: string
          instructions?: string | null
          status?: string
          surprise_id?: string
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "games_surprise_id_fkey"
            columns: ["surprise_id"]
            isOneToOne: false
            referencedRelation: "surprises"
            referencedColumns: ["id"]
          },
        ]
      }
      home_layouts: {
        Row: {
          updated_at: string
          user_id: string
          widgets: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          updated_at?: string
          user_id: string
          widgets?: NonNullable<Json>
        }
        Update: {
          updated_at?: string
          user_id?: string
          widgets?: NonNullable<Json>
        }
        Relationships: []
      }
      home_update_translations: {
        Row: {
          body: string | null
          home_update_id: string
          id: string
          locale: string
          title: string
        }
        ComputedFields: never
        Insert: {
          body?: string | null
          home_update_id: string
          id?: string
          locale: string
          title: string
        }
        Update: {
          body?: string | null
          home_update_id?: string
          id?: string
          locale?: string
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "home_update_translations_home_update_id_fkey"
            columns: ["home_update_id"]
            isOneToOne: false
            referencedRelation: "home_updates"
            referencedColumns: ["id"]
          },
        ]
      }
      home_updates: {
        Row: {
          created_at: string
          created_by: string
          expires_at: string | null
          id: string
          media_asset_id: string | null
          publish_at: string
          space_id: string
          status: string
          update_type: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by: string
          expires_at?: string | null
          id?: string
          media_asset_id?: string | null
          publish_at?: string
          space_id: string
          status?: string
          update_type: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string
          expires_at?: string | null
          id?: string
          media_asset_id?: string | null
          publish_at?: string
          space_id?: string
          status?: string
          update_type?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "home_updates_media_asset_id_fkey"
            columns: ["media_asset_id"]
            isOneToOne: false
            referencedRelation: "media_assets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "home_updates_space_id_fkey"
            columns: ["space_id"]
            isOneToOne: false
            referencedRelation: "couple_spaces"
            referencedColumns: ["id"]
          },
        ]
      }
      jar_note_translations: {
        Row: {
          body: string
          created_at: string
          locale: string
          note_id: string
          source_hash: string
          title: string | null
        }
        ComputedFields: never
        Insert: {
          body: string
          created_at?: string
          locale: string
          note_id: string
          source_hash: string
          title?: string | null
        }
        Update: {
          body?: string
          created_at?: string
          locale?: string
          note_id?: string
          source_hash?: string
          title?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "jar_note_translations_note_id_fkey"
            columns: ["note_id"]
            isOneToOne: false
            referencedRelation: "jar_notes"
            referencedColumns: ["id"]
          },
        ]
      }
      jar_notes: {
        Row: {
          author_id: string
          body: string
          created_at: string
          first_opened_at: string | null
          id: string
          is_read: boolean | null
          last_drawn_at: string | null
          paper: string
          recipient_id: string
          source_locale: string | null
          space_id: string
          times_drawn: number
          title: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          author_id: string
          body: string
          created_at?: string
          first_opened_at?: string | null
          id?: string
          is_read?: never
          last_drawn_at?: string | null
          paper?: string
          recipient_id: string
          source_locale?: string | null
          space_id: string
          times_drawn?: number
          title?: string | null
          updated_at?: string
        }
        Update: {
          author_id?: string
          body?: string
          created_at?: string
          first_opened_at?: string | null
          id?: string
          is_read?: never
          last_drawn_at?: string | null
          paper?: string
          recipient_id?: string
          source_locale?: string | null
          space_id?: string
          times_drawn?: number
          title?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "jar_notes_space_id_fkey"
            columns: ["space_id"]
            isOneToOne: false
            referencedRelation: "couple_spaces"
            referencedColumns: ["id"]
          },
        ]
      }
      letter_reads: {
        Row: {
          letter_id: string
          read_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          letter_id: string
          read_at?: string
          user_id: string
        }
        Update: {
          letter_id?: string
          read_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "letter_reads_letter_id_fkey"
            columns: ["letter_id"]
            isOneToOne: false
            referencedRelation: "letters"
            referencedColumns: ["id"]
          },
        ]
      }
      letter_translations: {
        Row: {
          body: string
          created_at: string
          id: string
          is_source: boolean
          letter_id: string
          locale: string
          origin: string
          source_hash: string | null
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          body: string
          created_at?: string
          id?: string
          is_source?: boolean
          letter_id: string
          locale: string
          origin?: string
          source_hash?: string | null
          title: string
          updated_at?: string
        }
        Update: {
          body?: string
          created_at?: string
          id?: string
          is_source?: boolean
          letter_id?: string
          locale?: string
          origin?: string
          source_hash?: string | null
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "letter_translations_letter_id_fkey"
            columns: ["letter_id"]
            isOneToOne: false
            referencedRelation: "letters"
            referencedColumns: ["id"]
          },
        ]
      }
      letters: {
        Row: {
          author_id: string
          category: string | null
          created_at: string
          id: string
          letter_type: string
          publish_at: string
          recipient_id: string
          space_id: string
          status: string
          unlock_at: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          author_id: string
          category?: string | null
          created_at?: string
          id?: string
          letter_type: string
          publish_at?: string
          recipient_id: string
          space_id: string
          status?: string
          unlock_at?: string | null
          updated_at?: string
        }
        Update: {
          author_id?: string
          category?: string | null
          created_at?: string
          id?: string
          letter_type?: string
          publish_at?: string
          recipient_id?: string
          space_id?: string
          status?: string
          unlock_at?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "letters_space_id_fkey"
            columns: ["space_id"]
            isOneToOne: false
            referencedRelation: "couple_spaces"
            referencedColumns: ["id"]
          },
        ]
      }
      media_assets: {
        Row: {
          created_at: string
          file_size: number | null
          id: string
          media_type: string
          metadata: NonNullable<Json>
          mime_type: string
          space_id: string
          storage_path: string
          uploaded_by: string
          visibility: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          file_size?: number | null
          id?: string
          media_type: string
          metadata?: NonNullable<Json>
          mime_type: string
          space_id: string
          storage_path: string
          uploaded_by: string
          visibility?: string
        }
        Update: {
          created_at?: string
          file_size?: number | null
          id?: string
          media_type?: string
          metadata?: NonNullable<Json>
          mime_type?: string
          space_id?: string
          storage_path?: string
          uploaded_by?: string
          visibility?: string
        }
        Relationships: [
          {
            foreignKeyName: "media_assets_space_id_fkey"
            columns: ["space_id"]
            isOneToOne: false
            referencedRelation: "couple_spaces"
            referencedColumns: ["id"]
          },
        ]
      }
      member_locations: {
        Row: {
          id: string
          latitude: number
          location_label: string
          longitude: number
          share_distance: boolean
          space_id: string
          timezone: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          latitude: number
          location_label: string
          longitude: number
          share_distance?: boolean
          space_id: string
          timezone?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          id?: string
          latitude?: number
          location_label?: string
          longitude?: number
          share_distance?: boolean
          space_id?: string
          timezone?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "member_locations_space_id_fkey"
            columns: ["space_id"]
            isOneToOne: false
            referencedRelation: "couple_spaces"
            referencedColumns: ["id"]
          },
        ]
      }
      memories: {
        Row: {
          caption: string | null
          caption_fr: string | null
          created_at: string
          created_by: string
          event_date: string | null
          id: string
          media_asset_id: string
          source_locale: string | null
          space_id: string
          title: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          caption?: string | null
          caption_fr?: string | null
          created_at?: string
          created_by: string
          event_date?: string | null
          id?: string
          media_asset_id: string
          source_locale?: string | null
          space_id: string
          title?: string | null
          updated_at?: string
        }
        Update: {
          caption?: string | null
          caption_fr?: string | null
          created_at?: string
          created_by?: string
          event_date?: string | null
          id?: string
          media_asset_id?: string
          source_locale?: string | null
          space_id?: string
          title?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "memories_media_asset_id_fkey"
            columns: ["media_asset_id"]
            isOneToOne: false
            referencedRelation: "media_assets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "memories_space_id_fkey"
            columns: ["space_id"]
            isOneToOne: false
            referencedRelation: "couple_spaces"
            referencedColumns: ["id"]
          },
        ]
      }
      memory_albums: {
        Row: {
          added_at: string
          album_id: string
          memory_id: string
          position: number
        }
        ComputedFields: never
        Insert: {
          added_at?: string
          album_id: string
          memory_id: string
          position?: number
        }
        Update: {
          added_at?: string
          album_id?: string
          memory_id?: string
          position?: number
        }
        Relationships: [
          {
            foreignKeyName: "memory_albums_album_id_fkey"
            columns: ["album_id"]
            isOneToOne: false
            referencedRelation: "albums"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "memory_albums_memory_id_fkey"
            columns: ["memory_id"]
            isOneToOne: false
            referencedRelation: "memories"
            referencedColumns: ["id"]
          },
        ]
      }
      memory_translations: {
        Row: {
          caption: string | null
          created_at: string
          locale: string
          memory_id: string
          origin: string
          source_hash: string
          title: string | null
          translated_by: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          caption?: string | null
          created_at?: string
          locale: string
          memory_id: string
          origin: string
          source_hash: string
          title?: string | null
          translated_by?: string
          updated_at?: string
        }
        Update: {
          caption?: string | null
          created_at?: string
          locale?: string
          memory_id?: string
          origin?: string
          source_hash?: string
          title?: string | null
          translated_by?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "memory_translations_memory_id_fkey"
            columns: ["memory_id"]
            isOneToOne: false
            referencedRelation: "memories"
            referencedColumns: ["id"]
          },
        ]
      }
      mood_checkins: {
        Row: {
          created_at: string
          id: string
          mood: string
          need: string | null
          note: string | null
          space_id: string
          user_id: string
          visibility: string
          want: string | null
          would_like: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          mood: string
          need?: string | null
          note?: string | null
          space_id: string
          user_id: string
          visibility?: string
          want?: string | null
          would_like?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          mood?: string
          need?: string | null
          note?: string | null
          space_id?: string
          user_id?: string
          visibility?: string
          want?: string | null
          would_like?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "mood_checkins_space_id_fkey"
            columns: ["space_id"]
            isOneToOne: false
            referencedRelation: "couple_spaces"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          avatar_url: string | null
          created_at: string
          display_name: string | null
          preferred_language: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          avatar_url?: string | null
          created_at?: string
          display_name?: string | null
          preferred_language?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          avatar_url?: string | null
          created_at?: string
          display_name?: string | null
          preferred_language?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      space_memberships: {
        Row: {
          id: string
          joined_at: string
          role: string
          space_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          joined_at?: string
          role: string
          space_id: string
          user_id: string
        }
        Update: {
          id?: string
          joined_at?: string
          role?: string
          space_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "space_memberships_space_id_fkey"
            columns: ["space_id"]
            isOneToOne: false
            referencedRelation: "couple_spaces"
            referencedColumns: ["id"]
          },
        ]
      }
      surprise_item_secrets: {
        Row: {
          item_id: string
          secret: NonNullable<Json>
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          item_id: string
          secret: NonNullable<Json>
          updated_at?: string
        }
        Update: {
          item_id?: string
          secret?: NonNullable<Json>
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "surprise_item_secrets_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: true
            referencedRelation: "surprise_items"
            referencedColumns: ["id"]
          },
        ]
      }
      surprise_item_translations: {
        Row: {
          content: string | null
          id: string
          locale: string
          surprise_item_id: string
          title: string | null
        }
        ComputedFields: never
        Insert: {
          content?: string | null
          id?: string
          locale: string
          surprise_item_id: string
          title?: string | null
        }
        Update: {
          content?: string | null
          id?: string
          locale?: string
          surprise_item_id?: string
          title?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "surprise_item_translations_surprise_item_id_fkey"
            columns: ["surprise_item_id"]
            isOneToOne: false
            referencedRelation: "surprise_items"
            referencedColumns: ["id"]
          },
        ]
      }
      surprise_items: {
        Row: {
          config: Json | null
          content: string | null
          created_at: string
          id: string
          item_type: string
          media_asset_id: string | null
          position: number
          reveal_at: string | null
          status: string
          surprise_id: string
        }
        ComputedFields: never
        Insert: {
          config?: Json | null
          content?: string | null
          created_at?: string
          id?: string
          item_type: string
          media_asset_id?: string | null
          position?: number
          reveal_at?: string | null
          status?: string
          surprise_id: string
        }
        Update: {
          config?: Json | null
          content?: string | null
          created_at?: string
          id?: string
          item_type?: string
          media_asset_id?: string | null
          position?: number
          reveal_at?: string | null
          status?: string
          surprise_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "surprise_items_media_asset_id_fkey"
            columns: ["media_asset_id"]
            isOneToOne: false
            referencedRelation: "media_assets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "surprise_items_surprise_id_fkey"
            columns: ["surprise_id"]
            isOneToOne: false
            referencedRelation: "surprises"
            referencedColumns: ["id"]
          },
        ]
      }
      surprise_openings: {
        Row: {
          opened_at: string
          surprise_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          opened_at?: string
          surprise_id: string
          user_id: string
        }
        Update: {
          opened_at?: string
          surprise_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "surprise_openings_surprise_id_fkey"
            columns: ["surprise_id"]
            isOneToOne: false
            referencedRelation: "surprises"
            referencedColumns: ["id"]
          },
        ]
      }
      surprise_translations: {
        Row: {
          description: string | null
          id: string
          locale: string
          surprise_id: string
          title: string
        }
        ComputedFields: never
        Insert: {
          description?: string | null
          id?: string
          locale: string
          surprise_id: string
          title: string
        }
        Update: {
          description?: string | null
          id?: string
          locale?: string
          surprise_id?: string
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "surprise_translations_surprise_id_fkey"
            columns: ["surprise_id"]
            isOneToOne: false
            referencedRelation: "surprises"
            referencedColumns: ["id"]
          },
        ]
      }
      surprises: {
        Row: {
          cover_media_id: string | null
          created_at: string
          created_by: string
          description: string | null
          event_id: string | null
          id: string
          label: string | null
          parent_id: string | null
          position: number
          present_type: string | null
          publish_at: string
          reveal_at: string | null
          space_id: string
          status: string
          surprise_type: string
          title: string
          updated_at: string
          wrapping: string | null
        }
        ComputedFields: never
        Insert: {
          cover_media_id?: string | null
          created_at?: string
          created_by: string
          description?: string | null
          event_id?: string | null
          id?: string
          label?: string | null
          parent_id?: string | null
          position?: number
          present_type?: string | null
          publish_at?: string
          reveal_at?: string | null
          space_id: string
          status?: string
          surprise_type: string
          title: string
          updated_at?: string
          wrapping?: string | null
        }
        Update: {
          cover_media_id?: string | null
          created_at?: string
          created_by?: string
          description?: string | null
          event_id?: string | null
          id?: string
          label?: string | null
          parent_id?: string | null
          position?: number
          present_type?: string | null
          publish_at?: string
          reveal_at?: string | null
          space_id?: string
          status?: string
          surprise_type?: string
          title?: string
          updated_at?: string
          wrapping?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "surprises_cover_media_id_fkey"
            columns: ["cover_media_id"]
            isOneToOne: false
            referencedRelation: "media_assets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "surprises_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "surprises_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "surprises"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "surprises_space_id_fkey"
            columns: ["space_id"]
            isOneToOne: false
            referencedRelation: "couple_spaces"
            referencedColumns: ["id"]
          },
        ]
      }
      user_preferences: {
        Row: {
          display_preferences: NonNullable<Json>
          notification_preferences: NonNullable<Json>
          timezone: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          display_preferences?: NonNullable<Json>
          notification_preferences?: NonNullable<Json>
          timezone?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          display_preferences?: NonNullable<Json>
          notification_preferences?: NonNullable<Json>
          timezone?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      affirmation_day_state: {
        Args: { p_day: string; p_space: string }
        Returns: Json
      }
      affirmation_is_live: {
        Args: { p_id: string; p_space: string }
        Returns: boolean
      }
      affirmation_texts: { Args: { p_id: string }; Returns: Json }
      another_affirmation: { Args: { p_from: string }; Returns: Json }
      answer_connection: {
        Args: {
          p_answer: string
          p_choice: number
          p_day: string
          p_done: boolean
        }
        Returns: Json
      }
      are_space_members: { Args: { p_user_id: string }; Returns: boolean }
      assert_media_in_space: {
        Args: { p_media_id: string; p_space_id: string }
        Returns: undefined
      }
      can_view_media: { Args: { p_media_id: string }; Returns: boolean }
      check_present_answer: {
        Args: { p_answer: string; p_item: string; p_step: number }
        Returns: Json
      }
      connection_activity_json: { Args: { p_id: string }; Returns: Json }
      connection_answered: {
        Args: { p_day: string; p_space: string }
        Returns: boolean
      }
      connection_day_state: {
        Args: { p_day: string; p_space: string; p_user: string }
        Returns: Json
      }
      connection_history: {
        Args: { p_before?: string; p_limit?: number }
        Returns: Json
      }
      conversation_card_json: { Args: { p_id: string }; Returns: Json }
      conversation_space_state: { Args: { p_space: string }; Returns: Json }
      conversation_state: { Args: Record<PropertyKey, never>; Returns: Json }
      daily_affirmation: { Args: Record<PropertyKey, never>; Returns: Json }
      daily_connection: { Args: Record<PropertyKey, never>; Returns: Json }
      delete_my_account: {
        Args: { p_delete_content?: boolean }
        Returns: undefined
      }
      draw_conversation_card: {
        Args: { p_category: string; p_from: string }
        Returns: Json
      }
      draw_jar_note: {
        Args: Record<PropertyKey, never>
        Returns: {
          author_id: string
          body: string
          created_at: string
          first_opened_at: string
          id: string
          paper: string
          source_locale: string
          title: string
          was_unread: boolean
        }[]
      }
      flip_conversation_card: { Args: { p_card: string }; Returns: Json }
      get_together_distance: {
        Args: Record<PropertyKey, never>
        Returns: {
          distance_km: number
          partner_label: string
          partner_shares: boolean
          partner_timezone: string
        }[]
      }
      home_layout_valid: { Args: { p: Json }; Returns: boolean }
      is_media_revealed: { Args: { p_media_id: string }; Returns: boolean }
      is_space_member: { Args: { p_space_id: string }; Returns: boolean }
      is_space_member_for_user: {
        Args: { p_space_id: string; p_user_id: string }
        Returns: boolean
      }
      is_space_owner: { Args: { p_space_id: string }; Returns: boolean }
      is_surprise_item_owner: { Args: { p_item: string }; Returns: boolean }
      jar_state: { Args: Record<PropertyKey, never>; Returns: Json }
      list_sealed_letters: {
        Args: Record<PropertyKey, never>
        Returns: {
          author_id: string
          category: string
          id: string
          letter_type: string
          publish_at: string
          unlock_at: string
        }[]
      }
      list_wrapped_presents: {
        Args: Record<PropertyKey, never>
        Returns: {
          id: string
          label: string
          parent_id: string
          position: number
          reveal_at: string
          wrapping: string
        }[]
      }
      media_original_path: { Args: { p_name: string }; Returns: string }
      my_space_id: { Args: Record<PropertyKey, never>; Returns: string }
      only_boolean_values: { Args: { p: Json }; Returns: boolean }
      path_space_id: { Args: { p_name: string }; Returns: string }
      realtime_topic_space: { Args: { p_topic: string }; Returns: string }
      save_conversation_card: {
        Args: { p_card: string; p_saved: boolean }
        Returns: Json
      }
      save_home_layout: { Args: { p_widgets: Json }; Returns: string }
      save_letter: {
        Args: {
          p_body: string
          p_category: string
          p_letter_id: string
          p_letter_type: string
          p_publish_at: string
          p_recipient_id: string
          p_source_locale: string
          p_space_id: string
          p_status: string
          p_title: string
          p_translation: Json
          p_unlock_at: string
        }
        Returns: string
      }
      set_main_countdown: {
        Args: { p_event: string; p_main: boolean }
        Returns: undefined
      }
      show_daily_affirmation: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      space_today: { Args: { p_space: string }; Returns: string }
      surprise_is_open: { Args: { p_surprise_id: string }; Returns: boolean }
    }
    Enums: {
      [_ in never]: never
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
    Enums: {},
  },
} as const
