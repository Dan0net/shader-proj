import { createClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseAnonKey) {
  throw new Error('Missing Supabase environment variables');
}

export const supabase = createClient(supabaseUrl, supabaseAnonKey);

export type Database = {
  public: {
    Tables: {
      shaders: {
        Row: {
          id: string;
          name: string;
          description: string;
          fragment_shader: string;
          user_id: string | null;
          created_at: string;
          updated_at: string;
          uniform_values: Record<string, number>;
          user_display_name: string | null;
        };
        Insert: {
          id?: string;
          name: string;
          description?: string;
          fragment_shader: string;
          user_id?: string | null;
          created_at?: string;
          updated_at?: string;
          uniform_values?: Record<string, number>;
          user_display_name?: string | null;
        };
        Update: {
          id?: string;
          name?: string;
          description?: string;
          fragment_shader?: string;
          user_id?: string | null;
          created_at?: string;
          updated_at?: string;
          uniform_values?: Record<string, number>;
          user_display_name?: string | null;
        };
      };
    };
  };
};