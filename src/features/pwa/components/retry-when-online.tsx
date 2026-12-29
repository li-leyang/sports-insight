"use client";

import { RotateCw } from "lucide-react";
import { useEffect } from "react";
import { Button } from "@/components/ui/button";

/** Reloads the page she wanted: when the connection comes back, or when she taps the button. */
export function RetryWhenOnline({ label }: { label: string }) {
  useEffect(() => {
    const reload = () => window.location.reload();
    window.addEventListener("online", reload);
    return () => window.removeEventListener("online", reload);
  }, []);
  return (
    <Button type="button" variant="secondary" onClick={() => window.location.reload()}>
      <RotateCw className="size-4" /> {label}
    </Button>
  );
}
