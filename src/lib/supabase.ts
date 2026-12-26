import { createClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

// Removes the key sent as a bearer token when nobody is signed in.
const options = {
  global: {
    fetch: async (input: RequestInfo | URL, init?: RequestInit) => {
      const headers = new Headers(init?.headers);
      const authorization = headers.get('Authorization');

      if (authorization === `Bearer ${supabaseKey}`) {
        headers.delete('Authorization');
      }

      return fetch(input, { ...init, headers });
    },
  },
};

export const supabase = createClient(supabaseUrl, supabaseKey, options);

/** For public forms: always anonymous, even on a device signed in to a Kelyani account. */
export const publicSupabase = createClient(supabaseUrl, supabaseKey, {
  ...options,
  auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false, storageKey: 'kelyani-public' },
});
