import { createClient } from '@supabase/supabase-js';

// Nilai dibaca dari .env (lokal) atau GitHub Secrets (saat build). Tidak ada key di kode.
const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY;

export const db = url && key ? createClient(url, key) : null;
export const ROW_ID = 'main';
