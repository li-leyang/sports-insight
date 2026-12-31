# Calendar planning

The calendar works out where she has to be from the games she covers, her events, and her trips and flights, and flags what can't all happen.
The rules are in `src/features/calendar/conflicts.ts`, unit tested in `tests/unit/calendar-conflicts.test.ts`.
The same code runs in the browser (so clashes show while she types or drags) and on the server (which refuses a clashing save unless she keeps it).

## Stays and travel days

- Games in one city (arenas under 50 km apart, so the Knicks and the Nets, or the Lakers and the Clippers) up to four days apart are one stay; on one booked trip they are one stay however far apart.
- A stay away from home has a travel day before it and after it; two stays a day or two apart share one travel day (`src/features/calendar/stays.ts`).
- Her changes to those travel days are saved in `travel_day_moves` (migration `0025`): another day, or none.
- A flight or a travel event on a travel day stands for it.

## Time

- Each item is placed at its real instant: games from ESPN's UTC tip-off, events in the time zone of where she is that day (the game's city, a stay's or a trip's city, else home), flights in each airport's time zone (`src/lib/airports.ts`).
- A covered game takes two hours before tip-off to three hours after; an interview or a team practice fits around the game itself (30 minutes before tip-off to the final).
- An event without an end time lasts an hour; a team practice two, another game she goes to (one she doesn't cover) and a travel event three.
- All-day events only clash with travel days.
- A travel day without a flight takes 07:00 to 21:00 where she wakes up, or the morning before a game that day.

## Clashes

| Kind                   | When                                                              | Severity                                                            |
| ---------------------- | ----------------------------------------------------------------- | ------------------------------------------------------------------- |
| Two cities in one day  | Two covered games on one day in different cities                  | Needs a fix                                                         |
| Two cities on one trip | A booked trip's games outside its city (or its first game's city) | Needs a fix                                                         |
| At the same time       | Two of games, timed events and flights overlap                    | Needs a fix for two games or a game and a flight, else worth a look |
| On a travel day        | An event on a travel day                                          | Worth a look                                                        |

- A clash's key is its kind and the ids of what clashes; **Keep it** saves the key in `calendar_conflict_acks`, so the clash stays listed as kept.
- Saving a game, event or trip compares the clashes with and without it; any new one that isn't kept refuses the save, with the clashes, until it is saved anyway.

## Dragging edges

- The first and last day of a trip, of a stay (its travel day there and its travel day back) and of an event can be dragged to another day: with a mouse by the grip that shows on the day's side (an event's at the ends of its chip), with a finger by holding the day for a moment, then dragging.
- An edge snaps to the day under the pointer and never crosses the other edge; a travel day stays on its side of the stay's games.
- While it is dragged, the days it would cover are outlined, the days it would leave fade, a bar at the top names it with its new days, and clashes show on the calendar as they would be.
- Escape puts it back.
- Let go with nothing new clashing, it is saved at once (`resizeTrip`, `resizeEvent`, `saveTravelDay`, checked again on the server).
- Let go on a clash, the item's form opens with the new days and the clash, for **Save anyway** or a change.
- From a keyboard, the same days are changed in the forms: a trip's **Edit trip**, an event's form, a travel day's row.
- The logic is in `src/features/calendar/edges.ts`, unit tested in `tests/unit/calendar-edges.test.ts`; the pointer handling in `components/use-edge-drag.ts`.
