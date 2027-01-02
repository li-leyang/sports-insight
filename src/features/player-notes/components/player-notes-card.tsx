import { Card } from "@/components/ui/card";
import { readPlayerNotes } from "../store";
import { NotesEditor } from "./notes-editor";

/** The player page's "My notes" card; nothing when signed out or Supabase isn't set up. `today` is her day. */
export async function PlayerNotesCard({ playerId, today }: { playerId: string; today: string }) {
  const read = await readPlayerNotes(playerId);
  if (read.data === undefined) return null;
  return (
    <Card id="my-notes" className="scroll-mt-20">
      <NotesEditor playerId={playerId} notes={read.data} today={today} failed={read.failed} />
    </Card>
  );
}
