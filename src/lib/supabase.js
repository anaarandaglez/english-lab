import { createClient } from '@supabase/supabase-js';

// Public values only: the project URL and the publishable (anon) key, which is meant for
// browsers and is limited by the database policies. Secret keys never reach this code.
const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;

export const configured = Boolean(url && key);

export const supabase = configured
  ? createClient(url, key, {
      auth: {
        persistSession: true,      // session survives reloads and restarts (MVP 2 requirement)
        autoRefreshToken: true,
        detectSessionInUrl: false, // email links are handled explicitly in account.js init()
        flowType: 'pkce',          // default Supabase emails come back as ?code=… (no clash with the hash router)
        storageKey: 'english-lab-auth',
      },
    })
  : null;
