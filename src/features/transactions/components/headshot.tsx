"use client";

import Image from "next/image";
import { useState } from "react";
import { cn } from "@/lib/cn";

/**
 * A player's round headshot, or an empty circle when ESPN has none. Some players' photo links are dead
 * (ESPN removed the photo), so a photo that fails to load falls back to the circle too. `inline` is a photo
 * in running text, which has no circle to keep: without a photo it is left out.
 */
export function Headshot({
  photo,
  size,
  inline = false,
  className,
}: {
  photo?: string;
  size: number;
  inline?: boolean;
  className?: string;
}) {
  const [failed, setFailed] = useState(false);
  if (inline && (!photo || failed)) return null;
  return (
    <span
      className={cn("relative inline-block shrink-0 overflow-hidden rounded-full bg-white/10 align-middle", className)}
      style={{ width: size, height: size }}
    >
      {photo && !failed && (
        <Image
          src={photo}
          alt=""
          fill
          sizes={`${size}px`}
          className="object-cover object-top"
          onError={() => setFailed(true)}
        />
      )}
    </span>
  );
}
