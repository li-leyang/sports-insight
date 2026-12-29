"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { requireUserClient } from "@/lib/auth";
import { deletePrep } from "./store";

/** Deletes one of her preps (row-level security keeps it to her own) and shows the page without it. */
export async function deletePrepAction(id: string): Promise<boolean> {
  if (!z.uuid().safeParse(id).success) return false;
  const { supabase } = await requireUserClient();
  const ok = await deletePrep(supabase, id);
  refresh();
  return ok;
}
