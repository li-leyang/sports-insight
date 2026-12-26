import Image from "next/image";
import { cn } from "@/lib/cn";

export function TeamLogo({
  src,
  name,
  size = 40,
  className,
}: {
  src?: string;
  name: string;
  size?: number;
  className?: string;
}) {
  if (!src)
    return (
      <span className={cn("inline-block rounded-full bg-white/10", className)} style={{ width: size, height: size }} />
    );
  return (
    <Image
      src={src}
      alt={name}
      width={size}
      height={size}
      className={cn("object-contain", className)}
      unoptimized={size <= 48}
    />
  );
}
