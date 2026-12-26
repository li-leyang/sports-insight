import { createBrowserClient } from "@supabase/ssr";
import type { Database } from "./database.types";

export function createClient(url: string, key: string) {
  return createBrowserClient<Database>(url, key);
}
