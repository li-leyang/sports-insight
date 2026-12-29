"use client";

import { RotateCw } from "lucide-react";
import { useEffect } from "react";
import { Button } from "@/components/ui/button";

/**
 * Whether the site answers now. Browsers fire "online" whenever a network comes up, which isn't always a working
 * connection (and Chrome fires a stray one as a page is left), so the page asks the server before reloading.
 * Page loads pass the service worker; this request doesn't, so the offline copy can't answer it.
 */
async function reachable(): Promise<boolean> {
  try {
    const response = await fetch(window.location.href, { method: "HEAD", cache: "no-store", redirect: "manual" });
    return response.type === "opaqueredirect" || response.status < 500;
  } catch {
    return false;
  }
}

/** Reloads the page she wanted: when the connection comes back, or when she taps the button. */
export function RetryWhenOnline({ label }: { label: string }) {
  useEffect(() => {
    let left = false;
    const onOnline = async () => {
      if ((await reachable()) && !left) window.location.reload();
    };
    const onLeave = () => {
      left = true;
    };
    window.addEventListener("online", onOnline);
    window.addEventListener("pagehide", onLeave);
    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("pagehide", onLeave);
    };
  }, []);
  return (
    <Button type="button" variant="secondary" onClick={() => window.location.reload()}>
      <RotateCw className="size-4" /> {label}
    </Button>
  );
}
