/**
 * Supabase settings. Personal features (calendar entries, trips, social accounts) need them;
 * public NBA pages work without them.
 */
export function getSupabaseEnv(): { url: string; key: string } | undefined {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  return url && key ? { url, key } : undefined;
}
