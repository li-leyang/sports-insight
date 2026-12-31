"use server";

import { z } from "zod";
import { requireUserClient } from "@/lib/auth";
import { READ_BATCH } from "./read-store";

const keys = z.array(z.string().min(1).max(300)).max(READ_BATCH);

/** The keys among these she has read, on any device. */
export async function readNotificationKeys(input: string[]): Promise<string[]> {
  const list = keys.parse(input);
  if (!list.length) return [];
  const { supabase } = await requireUserClient();
  const { data, error } = await supabase.from("notification_reads").select("key").in("key", list);
  if (error) throw new Error(`Could not read notifications: ${error.message}`);
  return data.map((r) => r.key);
}

/** Marks notifications read for her. Nothing else shows them, so no page needs refreshing. */
export async function markNotificationsRead(input: string[]): Promise<void> {
  const list = [...new Set(keys.parse(input))];
  if (!list.length) return;
  const { supabase } = await requireUserClient();
  const { error } = await supabase.from("notification_reads").upsert(
    list.map((key) => ({ key })),
    { onConflict: "user_id,key", ignoreDuplicates: true },
  );
  if (error) throw new Error(`Could not mark notifications read: ${error.message}`);
}
