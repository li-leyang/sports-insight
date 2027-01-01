"use client";

import { CalendarPlus } from "lucide-react";
import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/i18n/client";

/** What the page header asks the calendar to open: a new event, on a day. */
interface CalendarRequest {
  day: string;
}

const Context = createContext<{
  request?: CalendarRequest;
  ask: (request: CalendarRequest) => void;
  done: () => void;
} | null>(null);

/**
 * Lets the page header's button open the calendar's own event form, which knows her plans and so shows clashes
 * as she types. A request made before the calendar has loaded waits for it.
 */
export function CalendarRequests({ children }: { children: ReactNode }) {
  const [request, setRequest] = useState<CalendarRequest>();
  const done = useCallback(() => setRequest(undefined), []);
  const value = useMemo(() => ({ request, ask: setRequest, done }), [request, done]);
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

/** The request waiting for the calendar, and the call that says it's handled. */
export function useCalendarRequest() {
  const context = useContext(Context);
  return { request: context?.request, done: context?.done };
}

/** "Add event", beside "Add games" in the calendar's header. */
export function AddEventRequestButton({ defaultDay }: { defaultDay: string }) {
  const { t } = useI18n();
  const context = useContext(Context);
  return (
    <Button variant="secondary" onClick={() => context?.ask({ day: defaultDay })}>
      <CalendarPlus className="size-4" /> {t("calendar.addEventButton")}
    </Button>
  );
}
