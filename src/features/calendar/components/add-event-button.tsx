"use client";

import { CalendarPlus } from "lucide-react";
import { useCallback, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { useI18n } from "@/i18n/client";
import { EventForm } from "./event-form";

/**
 * "Add event", beside "Add games": anything else on her calendar, an interview on some day, a flight, a
 * personal day. Opens on `defaultDay` (today); the form picks the day.
 */
export function AddEventButton({ defaultDay }: { defaultDay: string }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  return (
    <>
      <Button variant="secondary" onClick={() => setOpen(true)}>
        <CalendarPlus className="size-4" /> {t("calendar.addEventButton")}
      </Button>
      <Dialog open={open} onClose={close} title={t("calendar.addEvent")}>
        {/* The dialog mounts its content only while open, so each time starts from an empty form. */}
        <EventForm defaultDay={defaultDay} onDone={close} />
      </Dialog>
    </>
  );
}
