"use client";

import Image from "next/image";
import { useState } from "react";

/**
 * A player's round headshot, or an empty circle when ESPN has none. Some players' photo links are dead
 * (ESPN removed the photo), so a photo that fails to load falls back to the circle too.
 */
export function Headshot({ photo, size }: { photo?: string; size: number }) {
  const [failed, setFailed] = useState(false);
  return (
    <span
      className="relative inline-block shrink-0 overflow-hidden rounded-full bg-white/10 align-middle"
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
