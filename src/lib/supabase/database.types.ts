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
      coloring_pages: {
        Row: {
          color_count: number
          created_at: string
          created_by: string
          geometry: NonNullable<Json>
          id: string
          preset: string
          region_count: number
          source_media_id: string | null
          space_id: string
          thumb: string
          title: string
        }
        ComputedFields: never
        Insert: {
          color_count: number
          created_at?: string
          created_by: string
          geometry: NonNullable<Json>
          id?: string
          preset: string
          region_count: number
          source_media_id?: string | null
          space_id: string
          thumb: string
          title: string
        }
        Update: {
          color_count?: number
          created_at?: string
          created_by?: string
          geometry?: NonNullable<Json>
          id?: string
          preset?: string
          region_count?: number
          source_media_id?: string | null
          space_id?: string
          thumb?: string
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "coloring_pages_source_media_id_fkey"
            columns: ["source_media_id"]
            isOneToOne: false
            referencedRelation: "media_assets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "coloring_pages_space_id_fkey"
            columns: ["space_id"]
            isOneToOne: false
            referencedRelation: "couple_spaces"
            referencedColumns: ["id"]
          },
        ]
      }
      coloring_works: {
        Row: {
          completed_at: string | null
          created_at: string
          created_by: string
          filled: number[]
          id: string
          illustration_id: string | null
          page_id: string | null
          region_count: number
          round: number
          shared: boolean
          space_id: string
          updated_at: string
          version: number
          coloring_state: Json | null
        }
        ComputedFields: "coloring_state"
        Insert: {
          completed_at?: string | null
          created_at?: string
          created_by: string
          filled?: number[]
          id?: string
          illustration_id?: string | null
          page_id?: string | null
          region_count: number
          round?: number
          shared?: boolean
          space_id: string
          updated_at?: string
          version?: number
        }
        Update: {
          completed_at?: string | null
          created_at?: string
          created_by?: string
          filled?: number[]
          id?: string
          illustration_id?: string | null
          page_id?: string | null
          region_count?: number
          round?: number
          shared?: boolean
          space_id?: string
          updated_at?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "coloring_works_page_id_fkey"
            columns: ["page_id"]
            isOneToOne: false
            referencedRelation: "coloring_pages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "coloring_works_space_id_fkey"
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
      notification_outbox: {
        Row: {
          attempts: number
          created_at: string
          dedupe_key: string
          event: string
          happened_at: string
          id: string
          last_error: string | null
          parts: string[]
          recipient_id: string
          request_id: number | null
          space_id: string
          status: string
          subject_id: string | null
          tried_at: string | null
          push_applies: boolean | null
        }
        ComputedFields: "push_applies"
        Insert: {
          attempts?: number
          created_at?: string
          dedupe_key: string
          event: string
          happened_at: string
          id?: string
          last_error?: string | null
          parts?: string[]
          recipient_id: string
          request_id?: number | null
          space_id: string
          status?: string
          subject_id?: string | null
          tried_at?: string | null
        }
        Update: {
          attempts?: number
          created_at?: string
          dedupe_key?: string
          event?: string
          happened_at?: string
          id?: string
          last_error?: string | null
          parts?: string[]
          recipient_id?: string
          request_id?: number | null
          space_id?: string
          status?: string
          subject_id?: string | null
          tried_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "notification_outbox_space_id_fkey"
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
      push_devices: {
        Row: {
          created_at: string
          environment: string
          id: string
          last_seen_at: string
          timezone: string
          token: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          environment: string
          id?: string
          last_seen_at?: string
          timezone: string
          token: string
          user_id: string
        }
        Update: {
          created_at?: string
          environment?: string
          id?: string
          last_seen_at?: string
          timezone?: string
          token?: string
          user_id?: string
        }
        Relationships: []
      }
      push_settings: {
        Row: {
          on_since: string | null
          only_row: boolean
        }
        ComputedFields: never
        Insert: {
          on_since?: string | null
          only_row?: boolean
        }
        Update: {
          on_since?: string | null
          only_row?: boolean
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
      tree_characters: {
        Row: {
          bottom: string
          gender: string
          hair: string
          hair_colour: string
          outfit: string
          skin: string
          sleeves: string
          space_id: string
          top: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          bottom: string
          gender: string
          hair: string
          hair_colour: string
          outfit: string
          skin: string
          sleeves: string
          space_id: string
          top: string
          updated_at?: string
          user_id: string
        }
        Update: {
          bottom?: string
          gender?: string
          hair?: string
          hair_colour?: string
          outfit?: string
          skin?: string
          sleeves?: string
          space_id?: string
          top?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "tree_characters_member"
            columns: ["space_id", "user_id"]
            isOneToOne: true
            referencedRelation: "space_memberships"
            referencedColumns: ["space_id", "user_id"]
          },
        ]
      }
      tree_ledger: {
        Row: {
          actor_id: string | null
          amount: number
          claim_key: string
          created_at: string
          id: number
          reason: string
          space_id: string
        }
        ComputedFields: never
        Insert: {
          actor_id?: string | null
          amount: number
          claim_key: string
          created_at?: string
          id?: never
          reason: string
          space_id: string
        }
        Update: {
          actor_id?: string | null
          amount?: number
          claim_key?: string
          created_at?: string
          id?: never
          reason?: string
          space_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "tree_ledger_space_id_fkey"
            columns: ["space_id"]
            isOneToOne: false
            referencedRelation: "trees"
            referencedColumns: ["space_id"]
          },
        ]
      }
      tree_settings: {
        Row: {
          key: string
          value: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          key: string
          value: NonNullable<Json>
        }
        Update: {
          key?: string
          value?: NonNullable<Json>
        }
        Relationships: []
      }
      tree_stages: {
        Row: {
          from_cycles: number
          id: string
          stage: number
        }
        ComputedFields: never
        Insert: {
          from_cycles: number
          id: string
          stage: number
        }
        Update: {
          from_cycles?: number
          id?: string
          stage?: number
        }
        Relationships: []
      }
      tree_waterings: {
        Row: {
          day: string
          space_id: string
          watered_at: string
          watered_by: string | null
        }
        ComputedFields: never
        Insert: {
          day: string
          space_id: string
          watered_at?: string
          watered_by?: string | null
        }
        Update: {
          day?: string
          space_id?: string
          watered_at?: string
          watered_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "tree_waterings_space_id_fkey"
            columns: ["space_id"]
            isOneToOne: false
            referencedRelation: "trees"
            referencedColumns: ["space_id"]
          },
        ]
      }
      trees: {
        Row: {
          clock_day: string
          dewdrops: number
          planted_at: string
          planted_by: string | null
          planted_day: string
          seed: number
          space_id: string
          updated_at: string
          version: number
        }
        ComputedFields: never
        Insert: {
          clock_day: string
          dewdrops?: number
          planted_at?: string
          planted_by?: string | null
          planted_day: string
          seed: number
          space_id: string
          updated_at?: string
          version?: number
        }
        Update: {
          clock_day?: string
          dewdrops?: number
          planted_at?: string
          planted_by?: string | null
          planted_day?: string
          seed?: number
          space_id?: string
          updated_at?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "trees_space_id_fkey"
            columns: ["space_id"]
            isOneToOne: true
            referencedRelation: "couple_spaces"
            referencedColumns: ["id"]
          },
        ]
      }
      user_preferences: {
        Row: {
          display_preferences: NonNullable<Json>
          notification_preferences: NonNullable<Json>
          reminder_time: string
          timezone: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          display_preferences?: NonNullable<Json>
          notification_preferences?: NonNullable<Json>
          reminder_time?: string
          timezone?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          display_preferences?: NonNullable<Json>
          notification_preferences?: NonNullable<Json>
          reminder_time?: string
          timezone?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      widget_keys: {
        Row: {
          created_at: string
          id: string
          key_hash: string
          last_used_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          key_hash: string
          last_used_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          key_hash?: string
          last_used_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "widget_keys_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
        ]
      }
      world_achievement_unlocks: {
        Row: {
          achievement_id: string
          space_id: string
          unlocked_at: string
          unlocked_by: string | null
        }
        ComputedFields: never
        Insert: {
          achievement_id: string
          space_id: string
          unlocked_at?: string
          unlocked_by?: string | null
        }
        Update: {
          achievement_id?: string
          space_id?: string
          unlocked_at?: string
          unlocked_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "world_achievement_unlocks_achievement_id_fkey"
            columns: ["achievement_id"]
            isOneToOne: false
            referencedRelation: "world_achievements"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "world_achievement_unlocks_space_id_fkey"
            columns: ["space_id"]
            isOneToOne: false
            referencedRelation: "worlds"
            referencedColumns: ["space_id"]
          },
        ]
      }
      world_achievements: {
        Row: {
          category: string
          counter: string
          id: string
          reward: NonNullable<Json>
          secret: boolean
          sort: number
          threshold: number
        }
        ComputedFields: never
        Insert: {
          category?: string
          counter: string
          id: string
          reward?: NonNullable<Json>
          secret?: boolean
          sort: number
          threshold: number
        }
        Update: {
          category?: string
          counter?: string
          id?: string
          reward?: NonNullable<Json>
          secret?: boolean
          sort?: number
          threshold?: number
        }
        Relationships: []
      }
      world_bouquets: {
        Row: {
          id: string
          rarity: string
          reward: NonNullable<Json>
          rule: NonNullable<Json>
          secret: boolean
          sort: number
        }
        ComputedFields: never
        Insert: {
          id: string
          rarity: string
          reward?: NonNullable<Json>
          rule: NonNullable<Json>
          secret?: boolean
          sort: number
        }
        Update: {
          id?: string
          rarity?: string
          reward?: NonNullable<Json>
          rule?: NonNullable<Json>
          secret?: boolean
          sort?: number
        }
        Relationships: []
      }
      world_celestials: {
        Row: {
          id: string
          rarity: string
          reward: NonNullable<Json>
          sort: number
          star: Json | null
          weight: number
        }
        ComputedFields: never
        Insert: {
          id: string
          rarity: string
          reward?: NonNullable<Json>
          sort: number
          star?: Json | null
          weight: number
        }
        Update: {
          id?: string
          rarity?: string
          reward?: NonNullable<Json>
          sort?: number
          star?: Json | null
          weight?: number
        }
        Relationships: []
      }
      world_challenge_templates: {
        Row: {
          id: string
          metric: string
          requirement: NonNullable<Json>
          reward: NonNullable<Json>
          target: number
          weight: number
        }
        ComputedFields: never
        Insert: {
          id: string
          metric: string
          requirement?: NonNullable<Json>
          reward?: NonNullable<Json>
          target: number
          weight?: number
        }
        Update: {
          id?: string
          metric?: string
          requirement?: NonNullable<Json>
          reward?: NonNullable<Json>
          target?: number
          weight?: number
        }
        Relationships: []
      }
      world_collection: {
        Row: {
          count: number
          first_at: string
          first_by: string | null
          item_id: string
          kind: string
          space_id: string
        }
        ComputedFields: never
        Insert: {
          count?: number
          first_at?: string
          first_by?: string | null
          item_id: string
          kind: string
          space_id: string
        }
        Update: {
          count?: number
          first_at?: string
          first_by?: string | null
          item_id?: string
          kind?: string
          space_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "world_collection_space_id_fkey"
            columns: ["space_id"]
            isOneToOne: false
            referencedRelation: "worlds"
            referencedColumns: ["space_id"]
          },
        ]
      }
      world_constellations: {
        Row: {
          created_at: string
          created_by: string | null
          dated: string | null
          description: string | null
          hue: string
          id: string
          name: string
          space_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          dated?: string | null
          description?: string | null
          hue?: string
          id?: string
          name: string
          space_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          dated?: string | null
          description?: string | null
          hue?: string
          id?: string
          name?: string
          space_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "world_constellations_space_id_fkey"
            columns: ["space_id"]
            isOneToOne: false
            referencedRelation: "worlds"
            referencedColumns: ["space_id"]
          },
        ]
      }
      world_cosmetics: {
        Row: {
          cost: number
          id: string
          requirement: NonNullable<Json>
          rooms: string[] | null
          slot: string
          sort: number
        }
        ComputedFields: never
        Insert: {
          cost: number
          id: string
          requirement?: NonNullable<Json>
          rooms?: string[] | null
          slot: string
          sort: number
        }
        Update: {
          cost?: number
          id?: string
          requirement?: NonNullable<Json>
          rooms?: string[] | null
          slot?: string
          sort?: number
        }
        Relationships: []
      }
      world_cosmetics_owned: {
        Row: {
          acquired_at: string
          acquired_by: string | null
          cosmetic_id: string
          space_id: string
        }
        ComputedFields: never
        Insert: {
          acquired_at?: string
          acquired_by?: string | null
          cosmetic_id: string
          space_id: string
        }
        Update: {
          acquired_at?: string
          acquired_by?: string | null
          cosmetic_id?: string
          space_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "world_cosmetics_owned_cosmetic_id_fkey"
            columns: ["cosmetic_id"]
            isOneToOne: false
            referencedRelation: "world_cosmetics"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "world_cosmetics_owned_space_id_fkey"
            columns: ["space_id"]
            isOneToOne: false
            referencedRelation: "worlds"
            referencedColumns: ["space_id"]
          },
        ]
      }
      world_counters: {
        Row: {
          counter: string
          space_id: string
          updated_at: string
          value: number
        }
        ComputedFields: never
        Insert: {
          counter: string
          space_id: string
          updated_at?: string
          value: number
        }
        Update: {
          counter?: string
          space_id?: string
          updated_at?: string
          value?: number
        }
        Relationships: [
          {
            foreignKeyName: "world_counters_space_id_fkey"
            columns: ["space_id"]
            isOneToOne: false
            referencedRelation: "worlds"
            referencedColumns: ["space_id"]
          },
        ]
      }
      world_day_activities: {
        Row: {
          activity: string
          completed_at: string
          day: string
          space_id: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          activity: string
          completed_at?: string
          day: string
          space_id: string
          user_id?: string | null
        }
        Update: {
          activity?: string
          completed_at?: string
          day?: string
          space_id?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "world_day_activities_space_id_fkey"
            columns: ["space_id"]
            isOneToOne: false
            referencedRelation: "worlds"
            referencedColumns: ["space_id"]
          },
        ]
      }
      world_decor_slots: {
        Row: {
          accepts: string[]
          id: string
          location_id: string
          requirement: NonNullable<Json>
          sort: number
        }
        ComputedFields: never
        Insert: {
          accepts: string[]
          id: string
          location_id: string
          requirement?: NonNullable<Json>
          sort: number
        }
        Update: {
          accepts?: string[]
          id?: string
          location_id?: string
          requirement?: NonNullable<Json>
          sort?: number
        }
        Relationships: [
          {
            foreignKeyName: "world_decor_slots_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "world_locations"
            referencedColumns: ["id"]
          },
        ]
      }
      world_decor_types: {
        Row: {
          category: string
          cost: number
          id: string
          rarity: string
          requirement: NonNullable<Json>
          sort: number
        }
        ComputedFields: never
        Insert: {
          category: string
          cost: number
          id: string
          rarity: string
          requirement?: NonNullable<Json>
          sort: number
        }
        Update: {
          category?: string
          cost?: number
          id?: string
          rarity?: string
          requirement?: NonNullable<Json>
          sort?: number
        }
        Relationships: []
      }
      world_decorations: {
        Row: {
          acquired_at: string
          acquired_by: string | null
          decor_id: string
          id: string
          placed_at: string | null
          placed_by: string | null
          slot_id: string | null
          space_id: string
        }
        ComputedFields: never
        Insert: {
          acquired_at?: string
          acquired_by?: string | null
          decor_id: string
          id?: string
          placed_at?: string | null
          placed_by?: string | null
          slot_id?: string | null
          space_id: string
        }
        Update: {
          acquired_at?: string
          acquired_by?: string | null
          decor_id?: string
          id?: string
          placed_at?: string | null
          placed_by?: string | null
          slot_id?: string | null
          space_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "world_decorations_decor_id_fkey"
            columns: ["decor_id"]
            isOneToOne: false
            referencedRelation: "world_decor_types"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "world_decorations_slot_id_fkey"
            columns: ["slot_id"]
            isOneToOne: false
            referencedRelation: "world_decor_slots"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "world_decorations_space_id_fkey"
            columns: ["space_id"]
            isOneToOne: false
            referencedRelation: "worlds"
            referencedColumns: ["space_id"]
          },
        ]
      }
      world_discoveries: {
        Row: {
          id: string
          location_id: string
          phases: string[]
          rarity: string
          requirement: NonNullable<Json>
          reward: NonNullable<Json>
          seed: string | null
          sort: number
          spots: string[]
          weight: number
        }
        ComputedFields: never
        Insert: {
          id: string
          location_id: string
          phases?: string[]
          rarity: string
          requirement?: NonNullable<Json>
          reward?: NonNullable<Json>
          seed?: string | null
          sort: number
          spots: string[]
          weight: number
        }
        Update: {
          id?: string
          location_id?: string
          phases?: string[]
          rarity?: string
          requirement?: NonNullable<Json>
          reward?: NonNullable<Json>
          seed?: string | null
          sort?: number
          spots?: string[]
          weight?: number
        }
        Relationships: [
          {
            foreignKeyName: "world_discoveries_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "world_locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "world_discoveries_seed_fkey"
            columns: ["seed"]
            isOneToOne: false
            referencedRelation: "world_species"
            referencedColumns: ["id"]
          },
        ]
      }
      world_events: {
        Row: {
          actor_id: string | null
          created_at: string
          data: NonNullable<Json>
          id: number
          kind: string
          space_id: string
          subject: string | null
          version: number
        }
        ComputedFields: never
        Insert: {
          actor_id?: string | null
          created_at?: string
          data?: NonNullable<Json>
          id?: never
          kind: string
          space_id: string
          subject?: string | null
          version: number
        }
        Update: {
          actor_id?: string | null
          created_at?: string
          data?: NonNullable<Json>
          id?: never
          kind?: string
          space_id?: string
          subject?: string | null
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "world_events_space_id_fkey"
            columns: ["space_id"]
            isOneToOne: false
            referencedRelation: "worlds"
            referencedColumns: ["space_id"]
          },
        ]
      }
      world_furnishing_types: {
        Row: {
          actions: NonNullable<Json>
          backed: boolean
          category: string
          cost: number
          d: number
          features: string[]
          flip: boolean
          glow: boolean
          id: string
          layer: string
          materials: NonNullable<Json>
          requirement: NonNullable<Json>
          rooms: string[] | null
          sort: number
          surfaces: number
          tall: boolean
          vessel: Json | null
          w: number
        }
        ComputedFields: never
        Insert: {
          actions?: NonNullable<Json>
          backed?: boolean
          category: string
          cost: number
          d?: number
          features?: string[]
          flip?: boolean
          glow?: boolean
          id: string
          layer: string
          materials?: NonNullable<Json>
          requirement?: NonNullable<Json>
          rooms?: string[] | null
          sort: number
          surfaces?: number
          tall?: boolean
          vessel?: Json | null
          w?: number
        }
        Update: {
          actions?: NonNullable<Json>
          backed?: boolean
          category?: string
          cost?: number
          d?: number
          features?: string[]
          flip?: boolean
          glow?: boolean
          id?: string
          layer?: string
          materials?: NonNullable<Json>
          requirement?: NonNullable<Json>
          rooms?: string[] | null
          sort?: number
          surfaces?: number
          tall?: boolean
          vessel?: Json | null
          w?: number
        }
        Relationships: []
      }
      world_furnishings: {
        Row: {
          acquired_at: string
          acquired_by: string | null
          col: number | null
          flipped: boolean
          flowers: string[]
          flowers_at: string | null
          flowers_by: string | null
          id: string
          layer: string | null
          materials: NonNullable<Json>
          parent_id: string | null
          placed_at: string | null
          placed_by: string | null
          room_id: string | null
          row: number | null
          shelf: string | null
          space_id: string
          spot: number | null
          state: NonNullable<Json>
          type_id: string
        }
        ComputedFields: never
        Insert: {
          acquired_at?: string
          acquired_by?: string | null
          col?: number | null
          flipped?: boolean
          flowers?: string[]
          flowers_at?: string | null
          flowers_by?: string | null
          id?: string
          layer?: string | null
          materials?: NonNullable<Json>
          parent_id?: string | null
          placed_at?: string | null
          placed_by?: string | null
          room_id?: string | null
          row?: number | null
          shelf?: string | null
          space_id: string
          spot?: number | null
          state?: NonNullable<Json>
          type_id: string
        }
        Update: {
          acquired_at?: string
          acquired_by?: string | null
          col?: number | null
          flipped?: boolean
          flowers?: string[]
          flowers_at?: string | null
          flowers_by?: string | null
          id?: string
          layer?: string | null
          materials?: NonNullable<Json>
          parent_id?: string | null
          placed_at?: string | null
          placed_by?: string | null
          room_id?: string | null
          row?: number | null
          shelf?: string | null
          space_id?: string
          spot?: number | null
          state?: NonNullable<Json>
          type_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "world_furnishings_room_id_fkey"
            columns: ["room_id"]
            isOneToOne: false
            referencedRelation: "world_rooms"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "world_furnishings_space_id_fkey"
            columns: ["space_id"]
            isOneToOne: false
            referencedRelation: "worlds"
            referencedColumns: ["space_id"]
          },
          {
            foreignKeyName: "world_furnishings_space_id_parent_id_fkey"
            columns: ["space_id", "parent_id"]
            isOneToOne: false
            referencedRelation: "world_furnishings"
            referencedColumns: ["space_id", "id"]
          },
          {
            foreignKeyName: "world_furnishings_type_id_fkey"
            columns: ["type_id"]
            isOneToOne: false
            referencedRelation: "world_furnishing_types"
            referencedColumns: ["id"]
          },
        ]
      }
      world_grove_creatures: {
        Row: {
          id: string
          milestone: string | null
          phases: string[]
          reward: NonNullable<Json>
          sort: number
          spots: string[]
          weight: number
        }
        ComputedFields: never
        Insert: {
          id: string
          milestone?: string | null
          phases: string[]
          reward?: NonNullable<Json>
          sort: number
          spots: string[]
          weight: number
        }
        Update: {
          id?: string
          milestone?: string | null
          phases?: string[]
          reward?: NonNullable<Json>
          sort?: number
          spots?: string[]
          weight?: number
        }
        Relationships: [
          {
            foreignKeyName: "world_grove_creatures_milestone_fkey"
            columns: ["milestone"]
            isOneToOne: false
            referencedRelation: "world_heartwood_milestones"
            referencedColumns: ["id"]
          },
        ]
      }
      world_grove_moment_log: {
        Row: {
          day: string
          done_at: string
          kind: string
          moment_id: string
          space_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          day: string
          done_at?: string
          kind: string
          moment_id: string
          space_id: string
          user_id: string
        }
        Update: {
          day?: string
          done_at?: string
          kind?: string
          moment_id?: string
          space_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "world_grove_moment_log_space_id_fkey"
            columns: ["space_id"]
            isOneToOne: false
            referencedRelation: "world_heartwood"
            referencedColumns: ["space_id"]
          },
        ]
      }
      world_grove_moments: {
        Row: {
          id: string
          kind: string
          milestone: string | null
          phases: string[]
          reward: NonNullable<Json>
          sort: number
          spots: string[]
          weight: number
        }
        ComputedFields: never
        Insert: {
          id: string
          kind: string
          milestone?: string | null
          phases: string[]
          reward?: NonNullable<Json>
          sort: number
          spots: string[]
          weight: number
        }
        Update: {
          id?: string
          kind?: string
          milestone?: string | null
          phases?: string[]
          reward?: NonNullable<Json>
          sort?: number
          spots?: string[]
          weight?: number
        }
        Relationships: [
          {
            foreignKeyName: "world_grove_moments_milestone_fkey"
            columns: ["milestone"]
            isOneToOne: false
            referencedRelation: "world_heartwood_milestones"
            referencedColumns: ["id"]
          },
        ]
      }
      world_grove_secrets: {
        Row: {
          id: string
          milestone: string
          phases: string[]
          requirement: NonNullable<Json>
          reward: NonNullable<Json>
          sort: number
          spot: string
        }
        ComputedFields: never
        Insert: {
          id: string
          milestone: string
          phases: string[]
          requirement?: NonNullable<Json>
          reward?: NonNullable<Json>
          sort: number
          spot: string
        }
        Update: {
          id?: string
          milestone?: string
          phases?: string[]
          requirement?: NonNullable<Json>
          reward?: NonNullable<Json>
          sort?: number
          spot?: string
        }
        Relationships: [
          {
            foreignKeyName: "world_grove_secrets_milestone_fkey"
            columns: ["milestone"]
            isOneToOne: false
            referencedRelation: "world_heartwood_milestones"
            referencedColumns: ["id"]
          },
        ]
      }
      world_grove_secrets_found: {
        Row: {
          found_at: string
          found_by: string | null
          secret_id: string
          space_id: string
        }
        ComputedFields: never
        Insert: {
          found_at?: string
          found_by?: string | null
          secret_id: string
          space_id: string
        }
        Update: {
          found_at?: string
          found_by?: string | null
          secret_id?: string
          space_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "world_grove_secrets_found_secret_id_fkey"
            columns: ["secret_id"]
            isOneToOne: false
            referencedRelation: "world_grove_secrets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "world_grove_secrets_found_space_id_fkey"
            columns: ["space_id"]
            isOneToOne: false
            referencedRelation: "world_heartwood"
            referencedColumns: ["space_id"]
          },
        ]
      }
      world_heartwood: {
        Row: {
          growth: number
          opened_at: string
          opened_by: string | null
          opened_on: string
          space_id: string
          stage: number
          stage_at: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          growth?: number
          opened_at?: string
          opened_by?: string | null
          opened_on: string
          space_id: string
          stage?: number
          stage_at?: string
          updated_at?: string
        }
        Update: {
          growth?: number
          opened_at?: string
          opened_by?: string | null
          opened_on?: string
          space_id?: string
          stage?: number
          stage_at?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "world_heartwood_space_id_fkey"
            columns: ["space_id"]
            isOneToOne: true
            referencedRelation: "worlds"
            referencedColumns: ["space_id"]
          },
          {
            foreignKeyName: "world_heartwood_stage_fkey"
            columns: ["stage"]
            isOneToOne: false
            referencedRelation: "world_heartwood_stages"
            referencedColumns: ["stage"]
          },
        ]
      }
      world_heartwood_growth: {
        Row: {
          amount: number
          claim_key: string
          created_at: string
          day: string
          id: number
          source: string
          space_id: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          amount: number
          claim_key: string
          created_at?: string
          day: string
          id?: never
          source: string
          space_id: string
          user_id?: string | null
        }
        Update: {
          amount?: number
          claim_key?: string
          created_at?: string
          day?: string
          id?: never
          source?: string
          space_id?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "world_heartwood_growth_source_fkey"
            columns: ["source"]
            isOneToOne: false
            referencedRelation: "world_heartwood_sources"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "world_heartwood_growth_space_id_fkey"
            columns: ["space_id"]
            isOneToOne: false
            referencedRelation: "world_heartwood"
            referencedColumns: ["space_id"]
          },
        ]
      }
      world_heartwood_milestones: {
        Row: {
          growth: number
          id: string
          min_days: number
          requirement: NonNullable<Json>
          reward: NonNullable<Json>
          sort: number
          stage: number
        }
        ComputedFields: never
        Insert: {
          growth: number
          id: string
          min_days?: number
          requirement?: NonNullable<Json>
          reward?: NonNullable<Json>
          sort: number
          stage: number
        }
        Update: {
          growth?: number
          id?: string
          min_days?: number
          requirement?: NonNullable<Json>
          reward?: NonNullable<Json>
          sort?: number
          stage?: number
        }
        Relationships: [
          {
            foreignKeyName: "world_heartwood_milestones_stage_fkey"
            columns: ["stage"]
            isOneToOne: false
            referencedRelation: "world_heartwood_stages"
            referencedColumns: ["stage"]
          },
        ]
      }
      world_heartwood_reached: {
        Row: {
          milestone_id: string
          reached_at: string
          reached_by: string | null
          space_id: string
        }
        ComputedFields: never
        Insert: {
          milestone_id: string
          reached_at?: string
          reached_by?: string | null
          space_id: string
        }
        Update: {
          milestone_id?: string
          reached_at?: string
          reached_by?: string | null
          space_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "world_heartwood_reached_milestone_id_fkey"
            columns: ["milestone_id"]
            isOneToOne: false
            referencedRelation: "world_heartwood_milestones"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "world_heartwood_reached_space_id_fkey"
            columns: ["space_id"]
            isOneToOne: false
            referencedRelation: "world_heartwood"
            referencedColumns: ["space_id"]
          },
        ]
      }
      world_heartwood_sources: {
        Row: {
          amount: number
          capped: boolean
          id: string
          per_day: number
          sort: number
        }
        ComputedFields: never
        Insert: {
          amount: number
          capped: boolean
          id: string
          per_day: number
          sort: number
        }
        Update: {
          amount?: number
          capped?: boolean
          id?: string
          per_day?: number
          sort?: number
        }
        Relationships: []
      }
      world_heartwood_stages: {
        Row: {
          growth: number
          min_days: number
          requirement: NonNullable<Json>
          reward: NonNullable<Json>
          stage: number
        }
        ComputedFields: never
        Insert: {
          growth: number
          min_days: number
          requirement?: NonNullable<Json>
          reward?: NonNullable<Json>
          stage: number
        }
        Update: {
          growth?: number
          min_days?: number
          requirement?: NonNullable<Json>
          reward?: NonNullable<Json>
          stage?: number
        }
        Relationships: []
      }
      world_house_finishes: {
        Row: {
          cosmetic_id: string
          room_id: string
          set_at: string
          set_by: string | null
          slot: string
          space_id: string
        }
        ComputedFields: never
        Insert: {
          cosmetic_id: string
          room_id: string
          set_at?: string
          set_by?: string | null
          slot: string
          space_id: string
        }
        Update: {
          cosmetic_id?: string
          room_id?: string
          set_at?: string
          set_by?: string | null
          slot?: string
          space_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "world_house_finishes_room_id_fkey"
            columns: ["room_id"]
            isOneToOne: false
            referencedRelation: "world_rooms"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "world_house_finishes_space_id_cosmetic_id_fkey"
            columns: ["space_id", "cosmetic_id"]
            isOneToOne: false
            referencedRelation: "world_cosmetics_owned"
            referencedColumns: ["space_id", "cosmetic_id"]
          },
          {
            foreignKeyName: "world_house_finishes_space_id_fkey"
            columns: ["space_id"]
            isOneToOne: false
            referencedRelation: "worlds"
            referencedColumns: ["space_id"]
          },
        ]
      }
      world_house_keepsakes: {
        Row: {
          id: string
          min_species: number
          requirement: NonNullable<Json>
          reward: NonNullable<Json>
          room: string | null
          sort: number
        }
        ComputedFields: never
        Insert: {
          id: string
          min_species?: number
          requirement?: NonNullable<Json>
          reward?: NonNullable<Json>
          room?: string | null
          sort: number
        }
        Update: {
          id?: string
          min_species?: number
          requirement?: NonNullable<Json>
          reward?: NonNullable<Json>
          room?: string | null
          sort?: number
        }
        Relationships: [
          {
            foreignKeyName: "world_house_keepsakes_room_fkey"
            columns: ["room"]
            isOneToOne: false
            referencedRelation: "world_rooms"
            referencedColumns: ["id"]
          },
        ]
      }
      world_house_notes: {
        Row: {
          author_id: string
          body: string
          created_at: string
          id: string
          seen_at: string | null
          source_locale: string | null
          space_id: string
          translation: Json | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          author_id: string
          body: string
          created_at?: string
          id?: string
          seen_at?: string | null
          source_locale?: string | null
          space_id: string
          translation?: Json | null
          updated_at?: string
        }
        Update: {
          author_id?: string
          body?: string
          created_at?: string
          id?: string
          seen_at?: string | null
          source_locale?: string | null
          space_id?: string
          translation?: Json | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "world_house_notes_space_id_fkey"
            columns: ["space_id"]
            isOneToOne: false
            referencedRelation: "worlds"
            referencedColumns: ["space_id"]
          },
        ]
      }
      world_house_progress: {
        Row: {
          done_at: string
          done_by: string | null
          project_id: string
          ready_at: string
          settled: boolean
          space_id: string
        }
        ComputedFields: never
        Insert: {
          done_at?: string
          done_by?: string | null
          project_id: string
          ready_at?: string
          settled?: boolean
          space_id: string
        }
        Update: {
          done_at?: string
          done_by?: string | null
          project_id?: string
          ready_at?: string
          settled?: boolean
          space_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "world_house_progress_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "world_house_projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "world_house_progress_space_id_fkey"
            columns: ["space_id"]
            isOneToOne: false
            referencedRelation: "worlds"
            referencedColumns: ["space_id"]
          },
        ]
      }
      world_house_projects: {
        Row: {
          area: string
          category: string
          cost: number
          gives: NonNullable<Json>
          hours: number
          id: string
          requirement: NonNullable<Json>
          reward: NonNullable<Json>
          sort: number
          step: number
        }
        ComputedFields: never
        Insert: {
          area: string
          category: string
          cost: number
          gives?: NonNullable<Json>
          hours?: number
          id: string
          requirement?: NonNullable<Json>
          reward?: NonNullable<Json>
          sort: number
          step: number
        }
        Update: {
          area?: string
          category?: string
          cost?: number
          gives?: NonNullable<Json>
          hours?: number
          id?: string
          requirement?: NonNullable<Json>
          reward?: NonNullable<Json>
          sort?: number
          step?: number
        }
        Relationships: []
      }
      world_house_rooms: {
        Row: {
          fire_lit_at: string | null
          fire_lit_by: string | null
          lamp_at: string | null
          lamp_by: string | null
          lamp_on: boolean
          opened_at: string
          previous: NonNullable<Json>
          room_id: string
          space_id: string
          state: NonNullable<Json>
          version: number
        }
        ComputedFields: never
        Insert: {
          fire_lit_at?: string | null
          fire_lit_by?: string | null
          lamp_at?: string | null
          lamp_by?: string | null
          lamp_on?: boolean
          opened_at?: string
          previous?: NonNullable<Json>
          room_id: string
          space_id: string
          state?: NonNullable<Json>
          version?: number
        }
        Update: {
          fire_lit_at?: string | null
          fire_lit_by?: string | null
          lamp_at?: string | null
          lamp_by?: string | null
          lamp_on?: boolean
          opened_at?: string
          previous?: NonNullable<Json>
          room_id?: string
          space_id?: string
          state?: NonNullable<Json>
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "world_house_rooms_room_id_fkey"
            columns: ["room_id"]
            isOneToOne: false
            referencedRelation: "world_rooms"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "world_house_rooms_space_id_fkey"
            columns: ["space_id"]
            isOneToOne: false
            referencedRelation: "worlds"
            referencedColumns: ["space_id"]
          },
        ]
      }
      world_inventory: {
        Row: {
          quantity: number
          space_id: string
          species_id: string
        }
        ComputedFields: never
        Insert: {
          quantity: number
          space_id: string
          species_id: string
        }
        Update: {
          quantity?: number
          space_id?: string
          species_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "world_inventory_space_id_fkey"
            columns: ["space_id"]
            isOneToOne: false
            referencedRelation: "worlds"
            referencedColumns: ["space_id"]
          },
          {
            foreignKeyName: "world_inventory_species_id_fkey"
            columns: ["species_id"]
            isOneToOne: false
            referencedRelation: "world_species"
            referencedColumns: ["id"]
          },
        ]
      }
      world_ledger: {
        Row: {
          actor_id: string | null
          claim_key: string | null
          created_at: string
          dew: number
          id: number
          reason: string
          ref: string | null
          space_id: string
          xp: number
        }
        ComputedFields: never
        Insert: {
          actor_id?: string | null
          claim_key?: string | null
          created_at?: string
          dew: number
          id?: never
          reason: string
          ref?: string | null
          space_id: string
          xp?: number
        }
        Update: {
          actor_id?: string | null
          claim_key?: string | null
          created_at?: string
          dew?: number
          id?: never
          reason?: string
          ref?: string | null
          space_id?: string
          xp?: number
        }
        Relationships: [
          {
            foreignKeyName: "world_ledger_space_id_fkey"
            columns: ["space_id"]
            isOneToOne: false
            referencedRelation: "worlds"
            referencedColumns: ["space_id"]
          },
        ]
      }
      world_levels: {
        Row: {
          level: number
          reward: NonNullable<Json>
          xp_required: number
        }
        ComputedFields: never
        Insert: {
          level: number
          reward?: NonNullable<Json>
          xp_required: number
        }
        Update: {
          level?: number
          reward?: NonNullable<Json>
          xp_required?: number
        }
        Relationships: []
      }
      world_locations: {
        Row: {
          id: string
          requirement: NonNullable<Json>
          sort: number
        }
        ComputedFields: never
        Insert: {
          id: string
          requirement?: NonNullable<Json>
          sort: number
        }
        Update: {
          id?: string
          requirement?: NonNullable<Json>
          sort?: number
        }
        Relationships: []
      }
      world_minigames: {
        Row: {
          config: NonNullable<Json>
          id: string
          reward: NonNullable<Json>
          sort: number
          weight: number
        }
        ComputedFields: never
        Insert: {
          config?: NonNullable<Json>
          id: string
          reward?: NonNullable<Json>
          sort: number
          weight: number
        }
        Update: {
          config?: NonNullable<Json>
          id?: string
          reward?: NonNullable<Json>
          sort?: number
          weight?: number
        }
        Relationships: []
      }
      world_plants: {
        Row: {
          care: number
          id: string
          moved_at: string | null
          planted_at: string
          planted_by: string | null
          plot_id: string
          slot: number
          space_id: string
          species_id: string
          stage: number
          stage_at: string
          watered_by: string | null
          watered_on: string | null
        }
        ComputedFields: never
        Insert: {
          care?: number
          id?: string
          moved_at?: string | null
          planted_at?: string
          planted_by?: string | null
          plot_id: string
          slot: number
          space_id: string
          species_id: string
          stage?: number
          stage_at?: string
          watered_by?: string | null
          watered_on?: string | null
        }
        Update: {
          care?: number
          id?: string
          moved_at?: string | null
          planted_at?: string
          planted_by?: string | null
          plot_id?: string
          slot?: number
          space_id?: string
          species_id?: string
          stage?: number
          stage_at?: string
          watered_by?: string | null
          watered_on?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "world_plants_plot_id_fkey"
            columns: ["plot_id"]
            isOneToOne: false
            referencedRelation: "world_plots"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "world_plants_space_id_fkey"
            columns: ["space_id"]
            isOneToOne: false
            referencedRelation: "worlds"
            referencedColumns: ["space_id"]
          },
          {
            foreignKeyName: "world_plants_species_id_fkey"
            columns: ["species_id"]
            isOneToOne: false
            referencedRelation: "world_species"
            referencedColumns: ["id"]
          },
        ]
      }
      world_plots: {
        Row: {
          capacity: number
          id: string
          kind: string
          location_id: string
          requirement: NonNullable<Json>
          sort: number
        }
        ComputedFields: never
        Insert: {
          capacity: number
          id: string
          kind: string
          location_id: string
          requirement?: NonNullable<Json>
          sort: number
        }
        Update: {
          capacity?: number
          id?: string
          kind?: string
          location_id?: string
          requirement?: NonNullable<Json>
          sort?: number
        }
        Relationships: [
          {
            foreignKeyName: "world_plots_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "world_locations"
            referencedColumns: ["id"]
          },
        ]
      }
      world_rooms: {
        Row: {
          actions: NonNullable<Json>
          grid: NonNullable<Json>
          id: string
          requirement: NonNullable<Json>
          reward: NonNullable<Json>
          sort: number
          surfaces: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          actions?: NonNullable<Json>
          grid?: NonNullable<Json>
          id: string
          requirement?: NonNullable<Json>
          reward?: NonNullable<Json>
          sort: number
          surfaces: NonNullable<Json>
        }
        Update: {
          actions?: NonNullable<Json>
          grid?: NonNullable<Json>
          id?: string
          requirement?: NonNullable<Json>
          reward?: NonNullable<Json>
          sort?: number
          surfaces?: NonNullable<Json>
        }
        Relationships: []
      }
      world_settings: {
        Row: {
          description: string
          key: string
          value: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          description: string
          key: string
          value: NonNullable<Json>
        }
        Update: {
          description?: string
          key?: string
          value?: NonNullable<Json>
        }
        Relationships: []
      }
      world_species: {
        Row: {
          care_per_water: number
          category: string
          id: string
          mature_reward: NonNullable<Json>
          passive_hours: number
          plot_kinds: string[]
          rarity: string
          requirement: NonNullable<Json>
          seed_cost: number
          sort: number
          stages: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          care_per_water: number
          category: string
          id: string
          mature_reward?: NonNullable<Json>
          passive_hours: number
          plot_kinds: string[]
          rarity: string
          requirement?: NonNullable<Json>
          seed_cost: number
          sort: number
          stages: NonNullable<Json>
        }
        Update: {
          care_per_water?: number
          category?: string
          id?: string
          mature_reward?: NonNullable<Json>
          passive_hours?: number
          plot_kinds?: string[]
          rarity?: string
          requirement?: NonNullable<Json>
          seed_cost?: number
          sort?: number
          stages?: NonNullable<Json>
        }
        Relationships: []
      }
      world_star_links: {
        Row: {
          constellation_id: string
          space_id: string
          star_a: string
          star_b: string
        }
        ComputedFields: never
        Insert: {
          constellation_id: string
          space_id: string
          star_a: string
          star_b: string
        }
        Update: {
          constellation_id?: string
          space_id?: string
          star_a?: string
          star_b?: string
        }
        Relationships: [
          {
            foreignKeyName: "world_star_links_a"
            columns: ["space_id", "star_a"]
            isOneToOne: false
            referencedRelation: "world_stars"
            referencedColumns: ["space_id", "id"]
          },
          {
            foreignKeyName: "world_star_links_b"
            columns: ["space_id", "star_b"]
            isOneToOne: false
            referencedRelation: "world_stars"
            referencedColumns: ["space_id", "id"]
          },
          {
            foreignKeyName: "world_star_links_constellation"
            columns: ["space_id", "constellation_id"]
            isOneToOne: false
            referencedRelation: "world_constellations"
            referencedColumns: ["space_id", "id"]
          },
        ]
      }
      world_stars: {
        Row: {
          category: string | null
          constellation_id: string | null
          description: string | null
          earned_at: string
          id: string
          image_media_id: string | null
          message: string | null
          message_by: string | null
          source: string
          source_id: string
          space_id: string
          special: boolean
          star_date: string | null
          style: string
          title: string | null
          updated_at: string
          updated_by: string | null
          x: number | null
          y: number | null
        }
        ComputedFields: never
        Insert: {
          category?: string | null
          constellation_id?: string | null
          description?: string | null
          earned_at?: string
          id?: string
          image_media_id?: string | null
          message?: string | null
          message_by?: string | null
          source: string
          source_id: string
          space_id: string
          special?: boolean
          star_date?: string | null
          style?: string
          title?: string | null
          updated_at?: string
          updated_by?: string | null
          x?: number | null
          y?: number | null
        }
        Update: {
          category?: string | null
          constellation_id?: string | null
          description?: string | null
          earned_at?: string
          id?: string
          image_media_id?: string | null
          message?: string | null
          message_by?: string | null
          source?: string
          source_id?: string
          space_id?: string
          special?: boolean
          star_date?: string | null
          style?: string
          title?: string | null
          updated_at?: string
          updated_by?: string | null
          x?: number | null
          y?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "world_stars_constellation"
            columns: ["space_id", "constellation_id"]
            isOneToOne: false
            referencedRelation: "world_constellations"
            referencedColumns: ["space_id", "id"]
          },
          {
            foreignKeyName: "world_stars_image_media_id_fkey"
            columns: ["image_media_id"]
            isOneToOne: false
            referencedRelation: "media_assets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "world_stars_space_id_fkey"
            columns: ["space_id"]
            isOneToOne: false
            referencedRelation: "worlds"
            referencedColumns: ["space_id"]
          },
        ]
      }
      world_swatches: {
        Row: {
          family: string
          id: string
          requirement: NonNullable<Json>
          sort: number
        }
        ComputedFields: never
        Insert: {
          family: string
          id: string
          requirement?: NonNullable<Json>
          sort: number
        }
        Update: {
          family?: string
          id?: string
          requirement?: NonNullable<Json>
          sort?: number
        }
        Relationships: []
      }
      world_weeks: {
        Row: {
          completed_at: string | null
          contributions: NonNullable<Json>
          created_at: string
          progress: number
          space_id: string
          target: number
          template_id: string
          week_start: string
        }
        ComputedFields: never
        Insert: {
          completed_at?: string | null
          contributions?: NonNullable<Json>
          created_at?: string
          progress?: number
          space_id: string
          target: number
          template_id: string
          week_start: string
        }
        Update: {
          completed_at?: string | null
          contributions?: NonNullable<Json>
          created_at?: string
          progress?: number
          space_id?: string
          target?: number
          template_id?: string
          week_start?: string
        }
        Relationships: [
          {
            foreignKeyName: "world_weeks_space_id_fkey"
            columns: ["space_id"]
            isOneToOne: false
            referencedRelation: "worlds"
            referencedColumns: ["space_id"]
          },
          {
            foreignKeyName: "world_weeks_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "world_challenge_templates"
            referencedColumns: ["id"]
          },
        ]
      }
      worlds: {
        Row: {
          arrangement_version: number
          cosmetics: NonNullable<Json>
          created_at: string
          dewdrops: number
          level: number
          sky_version: number
          space_id: string
          updated_at: string
          version: number
          xp: number
        }
        ComputedFields: never
        Insert: {
          arrangement_version?: number
          cosmetics?: NonNullable<Json>
          created_at?: string
          dewdrops?: number
          level?: number
          sky_version?: number
          space_id: string
          updated_at?: string
          version?: number
          xp?: number
        }
        Update: {
          arrangement_version?: number
          cosmetics?: NonNullable<Json>
          created_at?: string
          dewdrops?: number
          level?: number
          sky_version?: number
          space_id?: string
          updated_at?: string
          version?: number
          xp?: number
        }
        Relationships: [
          {
            foreignKeyName: "worlds_level_fkey"
            columns: ["level"]
            isOneToOne: false
            referencedRelation: "world_levels"
            referencedColumns: ["level"]
          },
          {
            foreignKeyName: "worlds_space_id_fkey"
            columns: ["space_id"]
            isOneToOne: true
            referencedRelation: "couple_spaces"
            referencedColumns: ["id"]
          },
        ]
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
      cancel_widget_key: { Args: { p_id: string }; Returns: undefined }
      check_present_answer: {
        Args: { p_answer: string; p_item: string; p_step: number }
        Returns: Json
      }
      coloring_fill: {
        Args: {
          p_add: number[]
          p_remove: number[]
          p_round: number
          p_work: string
        }
        Returns: Json
      }
      coloring_lock: {
        Args: { p_owner_only: boolean; p_work: string }
        Returns: {
          completed_at: string | null
          created_at: string
          created_by: string
          filled: number[]
          id: string
          illustration_id: string | null
          page_id: string | null
          region_count: number
          round: number
          shared: boolean
          space_id: string
          updated_at: string
          version: number
        }
        SetofOptions: {
          from: "*"
          to: "coloring_works"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      coloring_remove: { Args: { p_work: string }; Returns: undefined }
      coloring_reset: { Args: { p_work: string }; Returns: Json }
      coloring_share: {
        Args: { p_shared: boolean; p_work: string }
        Returns: Json
      }
      coloring_start: {
        Args: { p_illustration: string; p_page: string; p_regions: number }
        Returns: string
      }
      coloring_state: {
        Args: {
          p_work: Omit<
            Database["public"]["Tables"]["coloring_works"]["Row"],
            Database["public"]["Tables"]["coloring_works"]["ComputedFields"]
          >
        }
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
      create_widget_key: { Args: Record<PropertyKey, never>; Returns: Json }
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
      heartwood_find: { Args: { p_spot: string }; Returns: Json }
      heartwood_light: { Args: Record<PropertyKey, never>; Returns: Json }
      heartwood_moment: { Args: { p_moment: string }; Returns: Json }
      heartwood_secret: { Args: { p_secret: string }; Returns: Json }
      home_layout_valid: { Args: { p: Json }; Returns: boolean }
      house_arrange: {
        Args: { p_items: Json; p_room: string; p_version: number }
        Returns: Json
      }
      house_buy: { Args: { p_type: string }; Returns: Json }
      house_finish: {
        Args: { p_cosmetic: string; p_room: string; p_slot: string }
        Returns: Json
      }
      house_flowers: {
        Args: { p_piece: string; p_stems: string[] }
        Returns: Json
      }
      house_keepsake: { Args: { p_id: string }; Returns: Json }
      house_lamp: { Args: { p_on: boolean; p_room: string }; Returns: Json }
      house_light_fire: { Args: { p_room: string }; Returns: Json }
      house_note_remove: { Args: { p_id: string }; Returns: Json }
      house_note_seen: { Args: { p_id: string }; Returns: Json }
      house_note_translation: {
        Args: {
          p_body: string
          p_hash: string
          p_id: string
          p_locale: string
          p_source: string
        }
        Returns: undefined
      }
      house_note_write: {
        Args: { p_body: string; p_id: string }
        Returns: Json
      }
      house_put_out_fire: { Args: { p_room: string }; Returns: Json }
      house_restore: { Args: { p_project: string }; Returns: Json }
      house_set: {
        Args: { p_key: string; p_room: string; p_value: Json }
        Returns: Json
      }
      house_use: {
        Args: { p_key: string; p_piece: string; p_value: Json }
        Returns: Json
      }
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
      push_applies: {
        Args: {
          o: Omit<
            Database["public"]["Tables"]["notification_outbox"]["Row"],
            Database["public"]["Tables"]["notification_outbox"]["ComputedFields"]
          >
        }
        Returns: boolean
      }
      push_collect: { Args: { p_from: string }; Returns: undefined }
      push_reaches: { Args: { p_at: string; p_user: string }; Returns: boolean }
      push_settle: {
        Args: { p_content: string; p_request: number }
        Returns: undefined
      }
      push_tick: { Args: Record<PropertyKey, never>; Returns: number }
      push_wants: { Args: { p_key: string; p_user: string }; Returns: boolean }
      realtime_topic_space: { Args: { p_topic: string }; Returns: string }
      register_push_device: {
        Args: { p_environment: string; p_timezone: string; p_token: string }
        Returns: undefined
      }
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
      tree_announce: {
        Args: { p_kind: string; p_space: string }
        Returns: undefined
      }
      tree_clock: { Args: { p_space: string }; Returns: Json }
      tree_cycles: { Args: { p_space: string }; Returns: number }
      tree_plant: { Args: Record<PropertyKey, never>; Returns: Json }
      tree_save_character: {
        Args: {
          p_bottom: string
          p_gender: string
          p_hair: string
          p_hair_colour: string
          p_outfit: string
          p_skin: string
          p_sleeves: string
          p_top: string
        }
        Returns: Json
      }
      tree_snapshot: { Args: { p_space: string }; Returns: Json }
      tree_space: { Args: Record<PropertyKey, never>; Returns: string }
      tree_state: { Args: Record<PropertyKey, never>; Returns: Json }
      tree_summary: { Args: Record<PropertyKey, never>; Returns: Json }
      tree_today: { Args: { p_space: string }; Returns: string }
      tree_water: { Args: Record<PropertyKey, never>; Returns: Json }
      unregister_push_device: { Args: { p_token: string }; Returns: undefined }
      widget_countdown: { Args: { p_space: string }; Returns: Json }
      widget_state: { Args: { p_key: string }; Returns: Json }
      world_announce: {
        Args: { p_kind: string; p_space: string }
        Returns: number
      }
      world_arrange: {
        Args: { p_changes: Json; p_version: number }
        Returns: Json
      }
      world_begin: { Args: Record<PropertyKey, never>; Returns: string }
      world_bouquet_matches: {
        Args: { p_rule: Json; p_stems: string[]; p_vessel: string }
        Returns: boolean
      }
      world_bouquet_rule_valid: { Args: { p: Json }; Returns: boolean }
      world_bump: {
        Args: {
          p_absolute: boolean
          p_actor: string
          p_amount: number
          p_counter: string
          p_space: string
        }
        Returns: undefined
      }
      world_buy_cosmetic: { Args: { p_cosmetic: string }; Returns: Json }
      world_buy_decoration: { Args: { p_decor: string }; Returns: Json }
      world_care_amount: { Args: { p_space: string }; Returns: number }
      world_check_plot: {
        Args: {
          p_plot: string
          p_slot: number
          p_space: string
          p_species: string
        }
        Returns: undefined
      }
      world_collect: {
        Args: {
          p_actor: string
          p_item: string
          p_kind: string
          p_space: string
        }
        Returns: boolean
      }
      world_collect_dew: { Args: Record<PropertyKey, never>; Returns: Json }
      world_counter_valid: { Args: { p: string }; Returns: boolean }
      world_discover: { Args: { p_spot: string }; Returns: Json }
      world_earn_star: {
        Args: {
          p_actor: string
          p_date: string
          p_source: string
          p_source_id: string
          p_space: string
          p_special: boolean
          p_style: string
        }
        Returns: undefined
      }
      world_edit_constellation: {
        Args: {
          p_dated: string
          p_description: string
          p_expected: string
          p_hue: string
          p_id: string
          p_name: string
        }
        Returns: Json
      }
      world_edit_star: {
        Args: {
          p_category: string
          p_date: string
          p_description: string
          p_expected: string
          p_message: string
          p_star: string
          p_style: string
          p_title: string
        }
        Returns: Json
      }
      world_effective_care: {
        Args: {
          p_at: string
          p_care: number
          p_passive_hours: number
          p_planted: string
        }
        Returns: number
      }
      world_ensure: {
        Args: { p_actor: string; p_space: string }
        Returns: undefined
      }
      world_event: {
        Args: {
          p_actor: string
          p_data: Json
          p_kind: string
          p_space: string
          p_subject: string
        }
        Returns: number
      }
      world_fail: { Args: { p_code: string }; Returns: undefined }
      world_find_celestial: { Args: { p_id: string }; Returns: Json }
      world_grant: {
        Args: {
          p_actor: string
          p_claim: string
          p_dew: number
          p_reason: string
          p_ref: string
          p_space: string
          p_xp: number
        }
        Returns: boolean
      }
      world_growth_stage: {
        Args: {
          p_at: string
          p_care: number
          p_passive_hours: number
          p_planted: string
          p_stages: Json
        }
        Returns: number
      }
      world_hash_unit: { Args: { p: string }; Returns: number }
      world_heartwood_add: {
        Args: {
          p_actor: string
          p_claim: string
          p_source: string
          p_space: string
        }
        Returns: number
      }
      world_heartwood_effective: { Args: { p_space: string }; Returns: number }
      world_heartwood_settle: {
        Args: { p_actor: string; p_space: string }
        Returns: undefined
      }
      world_history: {
        Args: { p_before?: number; p_limit?: number }
        Returns: Json
      }
      world_house_actions_valid: { Args: { p: Json }; Returns: boolean }
      world_house_blocked: {
        Args: { p_room: string; p_space: string }
        Returns: {
          c: number
          plane: string
          r: number
        }[]
      }
      world_house_cells: {
        Args: { p_items: Json; p_space: string }
        Returns: {
          c: number
          id: string
          plane: string
          r: number
        }[]
      }
      world_house_check: {
        Args: { p_items: Json; p_room: string; p_space: string }
        Returns: undefined
      }
      world_house_complete: {
        Args: { p_actor: string; p_project: string; p_space: string }
        Returns: undefined
      }
      world_house_done: {
        Args: { p_project: string; p_space: string }
        Returns: boolean
      }
      world_house_draft: {
        Args: { p_items: Json; p_space: string }
        Returns: {
          backed: boolean
          col: number
          d: number
          f_room: string
          flip: boolean
          flipped: boolean
          id: string
          known: boolean
          layer: string
          materials: Json
          parent: string
          rooms: string[]
          row: number
          shelf: string
          spot: number
          surfaces: number
          t_layer: string
          t_materials: Json
          tall: boolean
          type_id: string
          w: number
        }[]
      }
      world_house_give: {
        Args: { p_actor: string; p_project: string; p_space: string }
        Returns: undefined
      }
      world_house_open_rooms: { Args: { p_space: string }; Returns: undefined }
      world_house_ready: {
        Args: { p_room: string; p_space: string; p_surface: string }
        Returns: boolean
      }
      world_house_settle: { Args: { p_space: string }; Returns: undefined }
      world_house_value_ok: {
        Args: { p_spec: Json; p_value: Json }
        Returns: boolean
      }
      world_id_valid: { Args: { p: string }; Returns: boolean }
      world_minigame_board: {
        Args: { p_day: string; p_game: string; p_space: string }
        Returns: Json
      }
      world_minigame_solved: {
        Args: { p_answer: Json; p_board: Json; p_game: string }
        Returns: boolean
      }
      world_move_plant: {
        Args: { p_plant: string; p_plot: string; p_slot: number }
        Returns: Json
      }
      world_phase: { Args: { p_space: string }; Returns: Json }
      world_plant: {
        Args: { p_plot: string; p_slot: number; p_species: string }
        Returns: Json
      }
      world_play: { Args: { p_answer: Json; p_game: string }; Returns: Json }
      world_prepare: { Args: { p_space: string }; Returns: undefined }
      world_remove_plant: { Args: { p_plant: string }; Returns: Json }
      world_requirement_met: {
        Args: { p_requirement: Json; p_space: string }
        Returns: boolean
      }
      world_requirement_valid: { Args: { p: Json }; Returns: boolean }
      world_reward_valid: { Args: { p: Json }; Returns: boolean }
      world_save_sky: {
        Args: { p_sky: Json; p_version: number }
        Returns: Json
      }
      world_set_star_image: {
        Args: { p_expected: string; p_media: string; p_star: string }
        Returns: Json
      }
      world_setting: { Args: { p_key: string }; Returns: Json }
      world_settle: { Args: { p_space: string }; Returns: undefined }
      world_snapshot: { Args: { p_space: string }; Returns: Json }
      world_snapshot_base: { Args: { p_space: string }; Returns: Json }
      world_snapshot_heartwood: { Args: { p_space: string }; Returns: Json }
      world_snapshot_house: { Args: { p_space: string }; Returns: Json }
      world_snapshot_meadow: { Args: { p_space: string }; Returns: Json }
      world_snapshot_progress: { Args: { p_space: string }; Returns: Json }
      world_snapshot_sky: { Args: { p_space: string }; Returns: Json }
      world_spend: {
        Args: {
          p_actor: string
          p_cost: number
          p_reason: string
          p_ref: string
          p_space: string
        }
        Returns: undefined
      }
      world_stages_valid: { Args: { p: Json }; Returns: boolean }
      world_state: { Args: Record<PropertyKey, never>; Returns: Json }
      world_summary: { Args: Record<PropertyKey, never>; Returns: Json }
      world_sync_locations: {
        Args: { p_actor: string; p_space: string }
        Returns: undefined
      }
      world_today_celestial: {
        Args: { p_space: string }
        Returns: {
          id: string
          reward: Json
          star: Json
          x: number
          y: number
        }[]
      }
      world_today_discovery: {
        Args: { p_space: string }
        Returns: {
          id: string
          phases: string[]
          reward: Json
          seed: string
          spot: string
        }[]
      }
      world_today_grove_find: {
        Args: { p_space: string }
        Returns: {
          id: string
          phases: string[]
          reward: Json
          seed: string
          spot: string
        }[]
      }
      world_today_grove_moments: {
        Args: { p_space: string }
        Returns: {
          id: string
          kind: string
          phases: string[]
          rank: number
          spot: string
        }[]
      }
      world_today_minigame: { Args: { p_space: string }; Returns: string }
      world_use_cosmetic: {
        Args: { p_cosmetic: string; p_slot: string }
        Returns: Json
      }
      world_vessel_valid: { Args: { p: Json }; Returns: boolean }
      world_water: { Args: { p_plant: string }; Returns: Json }
      world_weather: { Args: { p_space: string }; Returns: Json }
      world_week_start: { Args: { p_space: string }; Returns: string }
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
