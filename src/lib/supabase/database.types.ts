/**
 * Types for the tables in `supabase/migrations`. Keep in sync with the SQL.
 * Shape follows `supabase gen types typescript`, so it can be regenerated later.
 */
import type { BoxTeam } from "@/lib/nba/types";

type Row<T> = { Row: T; Insert: Partial<T>; Update: Partial<T>; Relationships: [] };

export type EventType = "travel" | "interview" | "key" | "personal";
export type SocialPlatform = "rednote" | "instagram" | "weibo" | "tiktok";
export type TemperatureUnit = "C" | "F";
export type UnitedStatus = "member" | "silver" | "gold" | "platinum" | "1k";
export type MarriottStatus = "member" | "silver" | "gold" | "platinum" | "titanium" | "ambassador";

export interface Database {
  public: {
    Tables: {
      box_scores: Row<{
        game_id: string;
        played_at: string;
        season: number;
        season_type: number;
        /** `version` is the box score shape (src/features/boxscores/store.ts); 1 when absent. */
        data: { version?: number; teams: [BoxTeam, BoxTeam] };
        added_at: string;
      }>;
      my_games: Row<{
        user_id: string;
        game_id: string;
        team_id: string;
        added_at: string;
      }>;
      profiles: Row<{
        user_id: string;
        temperature_unit: TemperatureUnit;
        home_city: string;
        home_lat: number;
        home_lon: number;
        show_us_holidays: boolean;
        show_cn_holidays: boolean;
        display_name: string | null;
        phone: string | null;
        united_number: string | null;
        united_status: UnitedStatus | null;
        marriott_number: string | null;
        marriott_status: MarriottStatus | null;
        updated_at: string;
      }>;
      events: Row<{
        id: string;
        user_id: string;
        title: string;
        type: EventType;
        starts_on: string;
        start_time: string | null;
        ends_on: string | null;
        location: string | null;
        notes: string | null;
        created_at: string;
      }>;
      trips: Row<{
        id: string;
        user_id: string;
        name: string;
        city: string | null;
        starts_on: string;
        ends_on: string;
        created_at: string;
      }>;
      flights: Row<{
        id: string;
        user_id: string;
        trip_id: string;
        airline: string | null;
        flight_number: string | null;
        from_airport: string | null;
        to_airport: string | null;
        departs_at: string;
        arrives_at: string | null;
        confirmation: string | null;
        created_at: string;
      }>;
      hotels: Row<{
        id: string;
        user_id: string;
        trip_id: string;
        name: string;
        address: string | null;
        check_in: string;
        check_out: string;
        confirmation: string | null;
        created_at: string;
      }>;
      social_accounts: Row<{
        user_id: string;
        platform: SocialPlatform;
        handle: string | null;
        profile_url: string | null;
        followers: number | null;
        followers_updated_at: string | null;
      }>;
    };
    Views: Record<never, never>;
    Functions: {
      is_email_allowed: { Args: { candidate: string }; Returns: boolean };
      add_box_scores: {
        Args: {
          token: string;
          games: {
            game_id: string;
            played_at: string;
            season: number;
            season_type: number;
            data: { version: number; teams: BoxTeam[] };
          }[];
        };
        Returns: number;
      };
    };
    Enums: {
      event_type: EventType;
      social_platform: SocialPlatform;
      temperature_unit: TemperatureUnit;
    };
    CompositeTypes: Record<never, never>;
  };
}
