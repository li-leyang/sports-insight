"use client";

import type { ReactNode } from "react";
import { clearOfflineData } from "@/features/pwa/offline-worker";

/** Signs out, wiping what was kept for offline first, so no one signing in after her sees her pages. */
export function SignOutForm({ signOut, children }: { signOut: () => Promise<void>; children: ReactNode }) {
  return (
    <form
      action={async () => {
        await clearOfflineData();
        await signOut();
      }}
    >
      {children}
    </form>
  );
}
