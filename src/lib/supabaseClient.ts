import { isSupabaseConfigured as hasSupabaseConfig, supabase as sharedSupabase } from "../api/supabaseClient";

export const isSupabaseConfigured = hasSupabaseConfig();
export const supabase = isSupabaseConfigured ? sharedSupabase : null;
