import {
  Cloud,
  CloudDrizzle,
  CloudFog,
  CloudLightning,
  CloudRain,
  CloudSun,
  Snowflake,
  Sun,
  type LucideIcon,
} from "lucide-react";
import type { Condition } from "@/lib/open-meteo/types";
import { cn } from "@/lib/cn";

const icons: Record<Condition, { icon: LucideIcon; color: string }> = {
  clear: { icon: Sun, color: "text-gold-400" },
  "partly-cloudy": { icon: CloudSun, color: "text-gold-400" },
  cloudy: { icon: Cloud, color: "text-white/70" },
  fog: { icon: CloudFog, color: "text-white/60" },
  drizzle: { icon: CloudDrizzle, color: "text-sky-400" },
  rain: { icon: CloudRain, color: "text-sky-400" },
  snow: { icon: Snowflake, color: "text-white" },
  storm: { icon: CloudLightning, color: "text-violet-400" },
};

export function WeatherIcon({ condition, className }: { condition: Condition; className?: string }) {
  const { icon: Icon, color } = icons[condition];
  return <Icon className={cn(color, className)} aria-hidden />;
}
