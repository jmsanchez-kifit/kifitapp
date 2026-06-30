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
    PostgrestVersion: "13.0.5"
  }
  public: {
    Tables: {
      app_settings: {
        Row: {
          key: string
          updated_at: string
          updated_by: string | null
          value: string
        }
        Insert: {
          key: string
          updated_at?: string
          updated_by?: string | null
          value: string
        }
        Update: {
          key?: string
          updated_at?: string
          updated_by?: string | null
          value?: string
        }
        Relationships: []
      }
      class_bookings: {
        Row: {
          cancelled_at: string | null
          cancelled_by: string | null
          created_at: string
          estado: Database["public"]["Enums"]["booking_status"]
          id: string
          session_id: string
          updated_at: string
          user_id: string
        }
        Insert: {
          cancelled_at?: string | null
          cancelled_by?: string | null
          created_at?: string
          estado?: Database["public"]["Enums"]["booking_status"]
          id?: string
          session_id: string
          updated_at?: string
          user_id: string
        }
        Update: {
          cancelled_at?: string | null
          cancelled_by?: string | null
          created_at?: string
          estado?: Database["public"]["Enums"]["booking_status"]
          id?: string
          session_id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "class_bookings_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "class_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      class_schedules: {
        Row: {
          activo: boolean
          coach_id: string | null
          created_at: string
          cupo_default: number
          dia_semana: number
          duracion_min: number
          group_id: string
          hora_inicio: string
          id: string
          nombre: string
          updated_at: string
        }
        Insert: {
          activo?: boolean
          coach_id?: string | null
          created_at?: string
          cupo_default?: number
          dia_semana: number
          duracion_min?: number
          group_id: string
          hora_inicio: string
          id?: string
          nombre: string
          updated_at?: string
        }
        Update: {
          activo?: boolean
          coach_id?: string | null
          created_at?: string
          cupo_default?: number
          dia_semana?: number
          duracion_min?: number
          group_id?: string
          hora_inicio?: string
          id?: string
          nombre?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "class_schedules_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "groups"
            referencedColumns: ["id"]
          },
        ]
      }
      class_sessions: {
        Row: {
          coach_id: string | null
          created_at: string
          cupo: number
          duracion_min: number
          estado: Database["public"]["Enums"]["session_status"]
          fecha: string
          group_id: string
          hora_inicio: string
          id: string
          nombre: string
          notas: string | null
          schedule_id: string | null
          updated_at: string
        }
        Insert: {
          coach_id?: string | null
          created_at?: string
          cupo?: number
          duracion_min?: number
          estado?: Database["public"]["Enums"]["session_status"]
          fecha: string
          group_id: string
          hora_inicio: string
          id?: string
          nombre: string
          notas?: string | null
          schedule_id?: string | null
          updated_at?: string
        }
        Update: {
          coach_id?: string | null
          created_at?: string
          cupo?: number
          duracion_min?: number
          estado?: Database["public"]["Enums"]["session_status"]
          fecha?: string
          group_id?: string
          hora_inicio?: string
          id?: string
          nombre?: string
          notas?: string | null
          schedule_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "class_sessions_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "class_sessions_schedule_id_fkey"
            columns: ["schedule_id"]
            isOneToOne: false
            referencedRelation: "class_schedules"
            referencedColumns: ["id"]
          },
        ]
      }
      class_waitlist: {
        Row: {
          created_at: string
          id: string
          position: number
          promoted_at: string | null
          session_id: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          position: number
          promoted_at?: string | null
          session_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          position?: number
          promoted_at?: string | null
          session_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "class_waitlist_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "class_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      exercise_logs: {
        Row: {
          band_color: string | null
          created_at: string
          exercise_id: string
          fecha: string
          id: string
          peso_real: number | null
          reps_reales: number | null
          serie_numero: number
          user_id: string
        }
        Insert: {
          band_color?: string | null
          created_at?: string
          exercise_id: string
          fecha?: string
          id?: string
          peso_real?: number | null
          reps_reales?: number | null
          serie_numero: number
          user_id: string
        }
        Update: {
          band_color?: string | null
          created_at?: string
          exercise_id?: string
          fecha?: string
          id?: string
          peso_real?: number | null
          reps_reales?: number | null
          serie_numero?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "exercise_logs_exercise_id_fkey"
            columns: ["exercise_id"]
            isOneToOne: false
            referencedRelation: "exercises"
            referencedColumns: ["id"]
          },
        ]
      }
      exercise_overrides: {
        Row: {
          created_at: string
          exercise_id: string
          id: string
          nombre_custom: string
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          exercise_id: string
          id?: string
          nombre_custom: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          exercise_id?: string
          id?: string
          nombre_custom?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      exercise_reps_overrides: {
        Row: {
          created_at: string
          exercise_id: string
          id: string
          reps: string
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          exercise_id: string
          id?: string
          reps: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          exercise_id?: string
          id?: string
          reps?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      exercises: {
        Row: {
          bloque: number
          cargas_referencia: string | null
          created_at: string
          id: string
          nombre: string
          notas: string | null
          orden: number
          reps_objetivo: string
          series_objetivo: number
          weekly_plan_id: string
        }
        Insert: {
          bloque?: number
          cargas_referencia?: string | null
          created_at?: string
          id?: string
          nombre: string
          notas?: string | null
          orden?: number
          reps_objetivo?: string
          series_objetivo?: number
          weekly_plan_id: string
        }
        Update: {
          bloque?: number
          cargas_referencia?: string | null
          created_at?: string
          id?: string
          nombre?: string
          notas?: string | null
          orden?: number
          reps_objetivo?: string
          series_objetivo?: number
          weekly_plan_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "exercises_weekly_plan_id_fkey"
            columns: ["weekly_plan_id"]
            isOneToOne: false
            referencedRelation: "weekly_plans"
            referencedColumns: ["id"]
          },
        ]
      }
      group_block_names: {
        Row: {
          bloque: number
          created_at: string
          group_id: string
          id: string
          nombre: string
          updated_at: string
        }
        Insert: {
          bloque: number
          created_at?: string
          group_id: string
          id?: string
          nombre: string
          updated_at?: string
        }
        Update: {
          bloque?: number
          created_at?: string
          group_id?: string
          id?: string
          nombre?: string
          updated_at?: string
        }
        Relationships: []
      }
      group_load_distribution: {
        Row: {
          created_at: string
          fase: string | null
          group_id: string
          id: string
          porcentaje_carga: number
          reps_default: string | null
          semana_numero: number
          updated_at: string
        }
        Insert: {
          created_at?: string
          fase?: string | null
          group_id: string
          id?: string
          porcentaje_carga: number
          reps_default?: string | null
          semana_numero: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          fase?: string | null
          group_id?: string
          id?: string
          porcentaje_carga?: number
          reps_default?: string | null
          semana_numero?: number
          updated_at?: string
        }
        Relationships: []
      }
      group_members: {
        Row: {
          group_id: string
          id: string
          joined_at: string
          user_id: string
        }
        Insert: {
          group_id: string
          id?: string
          joined_at?: string
          user_id: string
        }
        Update: {
          group_id?: string
          id?: string
          joined_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "group_members_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "group_members_user_id_profiles_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      group_training_config: {
        Row: {
          created_at: string
          current_phase_override: string | null
          group_id: string
          id: string
          program_start_date: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          current_phase_override?: string | null
          group_id: string
          id?: string
          program_start_date?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          current_phase_override?: string | null
          group_id?: string
          id?: string
          program_start_date?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "group_training_config_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: true
            referencedRelation: "groups"
            referencedColumns: ["id"]
          },
        ]
      }
      groups: {
        Row: {
          coach_id: string | null
          created_at: string
          descripcion: string | null
          id: string
          nombre: string
          updated_at: string
        }
        Insert: {
          coach_id?: string | null
          created_at?: string
          descripcion?: string | null
          id?: string
          nombre: string
          updated_at?: string
        }
        Update: {
          coach_id?: string | null
          created_at?: string
          descripcion?: string | null
          id?: string
          nombre?: string
          updated_at?: string
        }
        Relationships: []
      }
      inbody_measurements: {
        Row: {
          archivo_url: string | null
          created_at: string
          fecha: string
          grasa_corporal: number | null
          id: string
          masa_muscular: number | null
          notas: string | null
          peso_corporal: number
          porcentaje_grasa: number | null
          updated_at: string
          user_id: string
        }
        Insert: {
          archivo_url?: string | null
          created_at?: string
          fecha?: string
          grasa_corporal?: number | null
          id?: string
          masa_muscular?: number | null
          notas?: string | null
          peso_corporal: number
          porcentaje_grasa?: number | null
          updated_at?: string
          user_id: string
        }
        Update: {
          archivo_url?: string | null
          created_at?: string
          fecha?: string
          grasa_corporal?: number | null
          id?: string
          masa_muscular?: number | null
          notas?: string | null
          peso_corporal?: number
          porcentaje_grasa?: number | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      info_cards: {
        Row: {
          content: string
          created_at: string
          emoji: string | null
          id: string
          is_published: boolean
          orden: number
          section: string
          title: string
          updated_at: string
        }
        Insert: {
          content: string
          created_at?: string
          emoji?: string | null
          id?: string
          is_published?: boolean
          orden?: number
          section?: string
          title: string
          updated_at?: string
        }
        Update: {
          content?: string
          created_at?: string
          emoji?: string | null
          id?: string
          is_published?: boolean
          orden?: number
          section?: string
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      notification_recipients: {
        Row: {
          acknowledged_at: string | null
          created_at: string
          id: string
          notification_id: string
          read_at: string | null
          user_id: string
        }
        Insert: {
          acknowledged_at?: string | null
          created_at?: string
          id?: string
          notification_id: string
          read_at?: string | null
          user_id: string
        }
        Update: {
          acknowledged_at?: string | null
          created_at?: string
          id?: string
          notification_id?: string
          read_at?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "notification_recipients_notification_id_fkey"
            columns: ["notification_id"]
            isOneToOne: false
            referencedRelation: "notifications"
            referencedColumns: ["id"]
          },
        ]
      }
      notifications: {
        Row: {
          audience_ids: string[]
          audience_type: string
          created_at: string
          id: string
          mensaje: string
          push_sent: number
          sent_by: string
          titulo: string
          total_recipients: number
          url: string | null
        }
        Insert: {
          audience_ids?: string[]
          audience_type: string
          created_at?: string
          id?: string
          mensaje: string
          push_sent?: number
          sent_by: string
          titulo: string
          total_recipients?: number
          url?: string | null
        }
        Update: {
          audience_ids?: string[]
          audience_type?: string
          created_at?: string
          id?: string
          mensaje?: string
          push_sent?: number
          sent_by?: string
          titulo?: string
          total_recipients?: number
          url?: string | null
        }
        Relationships: []
      }
      profiles: {
        Row: {
          created_at: string
          email: string
          id: string
          master_code_validated: boolean
          nombre: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          email: string
          id: string
          master_code_validated?: boolean
          nombre: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          email?: string
          id?: string
          master_code_validated?: boolean
          nombre?: string
          updated_at?: string
        }
        Relationships: []
      }
      push_subscriptions: {
        Row: {
          auth: string
          created_at: string
          endpoint: string
          id: string
          p256dh: string
          updated_at: string
          user_agent: string | null
          user_id: string
        }
        Insert: {
          auth: string
          created_at?: string
          endpoint: string
          id?: string
          p256dh: string
          updated_at?: string
          user_agent?: string | null
          user_id: string
        }
        Update: {
          auth?: string
          created_at?: string
          endpoint?: string
          id?: string
          p256dh?: string
          updated_at?: string
          user_agent?: string | null
          user_id?: string
        }
        Relationships: []
      }
      reward_redemption_tokens: {
        Row: {
          created_at: string
          expires_at: string
          id: string
          token: string
          user_id: string
          user_reward_id: string
        }
        Insert: {
          created_at?: string
          expires_at?: string
          id?: string
          token: string
          user_id: string
          user_reward_id: string
        }
        Update: {
          created_at?: string
          expires_at?: string
          id?: string
          token?: string
          user_id?: string
          user_reward_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "reward_redemption_tokens_user_reward_id_fkey"
            columns: ["user_reward_id"]
            isOneToOne: true
            referencedRelation: "user_rewards"
            referencedColumns: ["id"]
          },
        ]
      }
      reward_tiers: {
        Row: {
          activo: boolean
          categoria: string | null
          created_at: string
          descripcion: string | null
          icono: string
          id: string
          meses_requeridos: number | null
          nombre: string
          orden: number
          premio_detalle: string | null
          premio_nombre: string | null
          premio_tipo: string | null
          semana_numero: number | null
          tipo: Database["public"]["Enums"]["reward_tipo"]
          updated_at: string
        }
        Insert: {
          activo?: boolean
          categoria?: string | null
          created_at?: string
          descripcion?: string | null
          icono?: string
          id?: string
          meses_requeridos?: number | null
          nombre: string
          orden?: number
          premio_detalle?: string | null
          premio_nombre?: string | null
          premio_tipo?: string | null
          semana_numero?: number | null
          tipo: Database["public"]["Enums"]["reward_tipo"]
          updated_at?: string
        }
        Update: {
          activo?: boolean
          categoria?: string | null
          created_at?: string
          descripcion?: string | null
          icono?: string
          id?: string
          meses_requeridos?: number | null
          nombre?: string
          orden?: number
          premio_detalle?: string | null
          premio_nombre?: string | null
          premio_tipo?: string | null
          semana_numero?: number | null
          tipo?: Database["public"]["Enums"]["reward_tipo"]
          updated_at?: string
        }
        Relationships: []
      }
      student_goals: {
        Row: {
          created_at: string
          estado: Database["public"]["Enums"]["goal_estado"]
          exercise_id: string | null
          fecha_objetivo: string | null
          id: string
          metric: string | null
          notas: string | null
          tipo: Database["public"]["Enums"]["goal_tipo"]
          titulo: string
          updated_at: string
          user_id: string
          valor_inicial: number | null
          valor_objetivo: number | null
        }
        Insert: {
          created_at?: string
          estado?: Database["public"]["Enums"]["goal_estado"]
          exercise_id?: string | null
          fecha_objetivo?: string | null
          id?: string
          metric?: string | null
          notas?: string | null
          tipo?: Database["public"]["Enums"]["goal_tipo"]
          titulo: string
          updated_at?: string
          user_id: string
          valor_inicial?: number | null
          valor_objetivo?: number | null
        }
        Update: {
          created_at?: string
          estado?: Database["public"]["Enums"]["goal_estado"]
          exercise_id?: string | null
          fecha_objetivo?: string | null
          id?: string
          metric?: string | null
          notas?: string | null
          tipo?: Database["public"]["Enums"]["goal_tipo"]
          titulo?: string
          updated_at?: string
          user_id?: string
          valor_inicial?: number | null
          valor_objetivo?: number | null
        }
        Relationships: []
      }
      student_plan_limits: {
        Row: {
          clases_por_semana: number
          created_at: string
          updated_at: string
          updated_by: string | null
          user_id: string
        }
        Insert: {
          clases_por_semana?: number
          created_at?: string
          updated_at?: string
          updated_by?: string | null
          user_id: string
        }
        Update: {
          clases_por_semana?: number
          created_at?: string
          updated_at?: string
          updated_by?: string | null
          user_id?: string
        }
        Relationships: []
      }
      student_plans: {
        Row: {
          created_at: string
          fecha_inicio: string
          frecuencia_semanal: number
          id: string
          notas: string | null
          plan_nombre: string
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          fecha_inicio?: string
          frecuencia_semanal?: number
          id?: string
          notas?: string | null
          plan_nombre?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          fecha_inicio?: string
          frecuencia_semanal?: number
          id?: string
          notas?: string | null
          plan_nombre?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      training_sessions: {
        Row: {
          calidad_sueno: number
          cansancio_acumulado: number
          created_at: string
          estres: number
          fecha: string
          id: string
          rpe: number | null
          user_id: string
        }
        Insert: {
          calidad_sueno: number
          cansancio_acumulado: number
          created_at?: string
          estres: number
          fecha?: string
          id?: string
          rpe?: number | null
          user_id: string
        }
        Update: {
          calidad_sueno?: number
          cansancio_acumulado?: number
          created_at?: string
          estres?: number
          fecha?: string
          id?: string
          rpe?: number | null
          user_id?: string
        }
        Relationships: []
      }
      user_reward_progress: {
        Row: {
          meses_acumulados: number
          semanas_cumplidas: number
          ultima_semana_cumplida: string | null
          updated_at: string
          user_id: string
        }
        Insert: {
          meses_acumulados?: number
          semanas_cumplidas?: number
          ultima_semana_cumplida?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          meses_acumulados?: number
          semanas_cumplidas?: number
          ultima_semana_cumplida?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      user_rewards: {
        Row: {
          delivered: boolean
          delivered_at: string | null
          delivered_by: string | null
          id: string
          manual: boolean
          notas: string | null
          semana: string | null
          tier_id: string
          unlocked_at: string
          user_id: string
        }
        Insert: {
          delivered?: boolean
          delivered_at?: string | null
          delivered_by?: string | null
          id?: string
          manual?: boolean
          notas?: string | null
          semana?: string | null
          tier_id: string
          unlocked_at?: string
          user_id: string
        }
        Update: {
          delivered?: boolean
          delivered_at?: string | null
          delivered_by?: string | null
          id?: string
          manual?: boolean
          notas?: string | null
          semana?: string | null
          tier_id?: string
          unlocked_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_rewards_tier_id_fkey"
            columns: ["tier_id"]
            isOneToOne: false
            referencedRelation: "reward_tiers"
            referencedColumns: ["id"]
          },
        ]
      }
      user_roles: {
        Row: {
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Insert: {
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
      wall_post_clicks: {
        Row: {
          clicked_at: string
          id: string
          post_id: string
          user_id: string
        }
        Insert: {
          clicked_at?: string
          id?: string
          post_id: string
          user_id: string
        }
        Update: {
          clicked_at?: string
          id?: string
          post_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "wall_post_clicks_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "wall_posts"
            referencedColumns: ["id"]
          },
        ]
      }
      wall_posts: {
        Row: {
          author_id: string
          category: string
          click_count: number
          content: string
          created_at: string
          emoji: string | null
          id: string
          is_published: boolean
          orden: number
          title: string
          updated_at: string
        }
        Insert: {
          author_id: string
          category?: string
          click_count?: number
          content: string
          created_at?: string
          emoji?: string | null
          id?: string
          is_published?: boolean
          orden?: number
          title: string
          updated_at?: string
        }
        Update: {
          author_id?: string
          category?: string
          click_count?: number
          content?: string
          created_at?: string
          emoji?: string | null
          id?: string
          is_published?: boolean
          orden?: number
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      wearable_connections: {
        Row: {
          access_token: string
          connected_at: string
          created_at: string
          expires_at: string | null
          id: string
          last_sync_at: string | null
          last_sync_error: string | null
          provider: string
          provider_user_id: string | null
          refresh_token: string | null
          scopes: string | null
          updated_at: string
          user_id: string
        }
        Insert: {
          access_token: string
          connected_at?: string
          created_at?: string
          expires_at?: string | null
          id?: string
          last_sync_at?: string | null
          last_sync_error?: string | null
          provider: string
          provider_user_id?: string | null
          refresh_token?: string | null
          scopes?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          access_token?: string
          connected_at?: string
          created_at?: string
          expires_at?: string | null
          id?: string
          last_sync_at?: string | null
          last_sync_error?: string | null
          provider?: string
          provider_user_id?: string | null
          refresh_token?: string | null
          scopes?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      wearable_daily_metrics: {
        Row: {
          calorias: number | null
          created_at: string
          fc_promedio: number | null
          fc_reposo: number | null
          fecha: string
          hrv: number | null
          id: string
          minutos_activos: number | null
          pasos: number | null
          peso_kg: number | null
          provider: string
          raw: Json | null
          sueno_calidad: number | null
          sueno_fases: Json | null
          sueno_minutos: number | null
          updated_at: string
          user_id: string
        }
        Insert: {
          calorias?: number | null
          created_at?: string
          fc_promedio?: number | null
          fc_reposo?: number | null
          fecha: string
          hrv?: number | null
          id?: string
          minutos_activos?: number | null
          pasos?: number | null
          peso_kg?: number | null
          provider: string
          raw?: Json | null
          sueno_calidad?: number | null
          sueno_fases?: Json | null
          sueno_minutos?: number | null
          updated_at?: string
          user_id: string
        }
        Update: {
          calorias?: number | null
          created_at?: string
          fc_promedio?: number | null
          fc_reposo?: number | null
          fecha?: string
          hrv?: number | null
          id?: string
          minutos_activos?: number | null
          pasos?: number | null
          peso_kg?: number | null
          provider?: string
          raw?: Json | null
          sueno_calidad?: number | null
          sueno_fases?: Json | null
          sueno_minutos?: number | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      wearable_oauth_states: {
        Row: {
          code_verifier: string | null
          created_at: string
          expires_at: string
          provider: string
          redirect_uri: string
          state: string
          user_id: string
        }
        Insert: {
          code_verifier?: string | null
          created_at?: string
          expires_at?: string
          provider: string
          redirect_uri: string
          state: string
          user_id: string
        }
        Update: {
          code_verifier?: string | null
          created_at?: string
          expires_at?: string
          provider?: string
          redirect_uri?: string
          state?: string
          user_id?: string
        }
        Relationships: []
      }
      weekly_plans: {
        Row: {
          created_at: string
          dia: number
          group_id: string
          id: string
          notas: string | null
          semana: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          dia: number
          group_id: string
          id?: string
          notas?: string | null
          semana: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          dia?: number
          group_id?: string
          id?: string
          notas?: string | null
          semana?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "weekly_plans_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "groups"
            referencedColumns: ["id"]
          },
        ]
      }
      wellness_logs: {
        Row: {
          alert_status: string
          created_at: string
          energy_score: number
          fecha: string
          id: string
          mood_score: number
          notes: string | null
          sleep_hours: number | null
          sleep_score: number
          soreness_score: number
          stress_score: number
          user_id: string
          wellness_score: number
        }
        Insert: {
          alert_status?: string
          created_at?: string
          energy_score: number
          fecha?: string
          id?: string
          mood_score: number
          notes?: string | null
          sleep_hours?: number | null
          sleep_score: number
          soreness_score: number
          stress_score: number
          user_id: string
          wellness_score?: number
        }
        Update: {
          alert_status?: string
          created_at?: string
          energy_score?: number
          fecha?: string
          id?: string
          mood_score?: number
          notes?: string | null
          sleep_hours?: number | null
          sleep_score?: number
          soreness_score?: number
          stress_score?: number
          user_id?: string
          wellness_score?: number
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      _generate_random_code: { Args: { _len?: number }; Returns: string }
      _monday_of: { Args: { _d: string }; Returns: string }
      book_class: { Args: { _session_id: string }; Returns: Json }
      cancel_booking: { Args: { _booking_id: string }; Returns: Json }
      complete_master_code_validation: {
        Args: { _code: string }
        Returns: boolean
      }
      create_reward_redemption_token: {
        Args: { _user_reward_id: string }
        Returns: {
          expires_at: string
          token: string
        }[]
      }
      enroll_user_in_all_groups: {
        Args: { _user_id: string }
        Returns: undefined
      }
      generate_sessions_from_schedule: {
        Args: { _hasta: string; _schedule_id: string }
        Returns: number
      }
      get_master_code: { Args: never; Returns: string }
      get_user_role: {
        Args: { _user_id: string }
        Returns: Database["public"]["Enums"]["app_role"]
      }
      get_user_weekly_usage: {
        Args: { _monday: string; _user_id: string }
        Returns: number
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      increment_wall_post_clicks: {
        Args: { post_id: string }
        Returns: undefined
      }
      is_coach_of_group: {
        Args: { _group_id: string; _user_id: string }
        Returns: boolean
      }
      is_coach_of_member: {
        Args: { _coach_id: string; _member_id: string }
        Returns: boolean
      }
      is_member_of_group: {
        Args: { _group_id: string; _user_id: string }
        Returns: boolean
      }
      leave_waitlist: { Args: { _session_id: string }; Returns: boolean }
      list_available_classes: {
        Args: { _days?: number; _from?: string }
        Returns: {
          already_started: boolean
          coach_id: string
          coach_nombre: string
          cupo: number
          duracion_min: number
          estado: Database["public"]["Enums"]["session_status"]
          fecha: string
          group_id: string
          group_nombre: string
          hora_inicio: string
          hours_until: number
          id: string
          is_full: boolean
          my_booking_estado: Database["public"]["Enums"]["booking_status"]
          my_booking_id: string
          my_waitlist_position: number
          nombre: string
          ocupados: number
          waitlist_count: number
          weekly_limit: number
          weekly_used: number
          within_booking_window: boolean
        }[]
      }
      list_coach_sessions: {
        Args: { _days?: number; _from?: string }
        Returns: {
          asistieron: number
          cupo: number
          duracion_min: number
          estado: Database["public"]["Enums"]["session_status"]
          fecha: string
          group_id: string
          group_nombre: string
          hora_inicio: string
          id: string
          no_show: number
          nombre: string
          reservados: number
        }[]
      }
      list_session_bookings: {
        Args: { _session_id: string }
        Returns: {
          booking_id: string
          created_at: string
          email: string
          estado: Database["public"]["Enums"]["booking_status"]
          nombre: string
          user_id: string
        }[]
      }
      mark_attendance: {
        Args: {
          _booking_id: string
          _estado: Database["public"]["Enums"]["booking_status"]
        }
        Returns: Database["public"]["Enums"]["booking_status"]
      }
      promote_waitlist: { Args: { _session_id: string }; Returns: string }
      recompute_user_rewards: { Args: { _user_id: string }; Returns: undefined }
      redeem_reward_token: {
        Args: { _notas?: string; _token: string }
        Returns: {
          alumno_id: string
          alumno_nombre: string
          premio_nombre: string
          tier_icono: string
          tier_nombre: string
          user_reward_id: string
        }[]
      }
      regenerate_master_code: { Args: never; Returns: string }
      validate_master_code: { Args: { _code: string }; Returns: boolean }
    }
    Enums: {
      app_role: "alumno" | "coach" | "admin"
      booking_status:
        | "reservada"
        | "cancelada"
        | "cancelada_tardia"
        | "asistida"
        | "no_show"
      goal_estado: "en_progreso" | "cumplido" | "pausado"
      goal_tipo: "principal" | "secundario"
      reward_tipo: "semanal" | "mensual"
      session_status: "activa" | "cancelada"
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never,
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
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
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never,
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
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never,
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
      app_role: ["alumno", "coach", "admin"],
      booking_status: [
        "reservada",
        "cancelada",
        "cancelada_tardia",
        "asistida",
        "no_show",
      ],
      goal_estado: ["en_progreso", "cumplido", "pausado"],
      goal_tipo: ["principal", "secundario"],
      reward_tipo: ["semanal", "mensual"],
      session_status: ["activa", "cancelada"],
    },
  },
} as const
