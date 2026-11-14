import { createClient } from "@supabase/supabase-js";

// Browser-safe client: the publishable key is meant to ship in the bundle.
// The Supabase secret key must never be imported here or anywhere client-side.
export const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
);
