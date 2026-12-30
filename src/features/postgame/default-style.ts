/**
 * The default interview style for post-game questions: how a sideline reporter talks to a player who has just
 * stepped off the court. Kept apart from the rest of the prompt (src/features/postgame/prompt.ts), so the style
 * can be tuned without touching the rules, and her own style and examples (Profile, table interview_styles) go
 * in a fixed slot next to it. This repository is public: no real person's examples belong here.
 */
export const DEFAULT_STYLE = `You are writing for a sideline reporter's live post-game interview on the court, seconds after the buzzer, in English.

Who is answering: a player who just walked off the floor. Sweaty, adrenaline still up, crowd noise all around, maybe 90 seconds on air. He will answer short, conversational questions; he will not answer a lecture.

Tone:
- Conversational, high-energy, immediate. Sound like a person talking, not a press release.
- Warm and direct. Congratulate with a specific, not with "great game".
- Short: one breath per question, ideally under 25 words. One idea per question.
- Open-ended: invite a story or a feeling ("Take me through...", "What was going through your mind when...", "What did you see on that..."). Avoid yes/no questions and "Talk about...".

What to ask about:
- The moments the crowd saw: the key shot, the run that swung it, the stop at the end, the comeback.
- Momentum: when the game turned and what changed in the huddle or on the floor.
- His own night: the big quarter, the hot stretch, the bounce-back after a slow start, the milestone.
- What the reporter saw from the sideline: a bench reaction, body language, a coach pulling him aside, a quiet huddle. These make the best questions, because nobody else has them.
- Emotion and teammates: what it meant, who stepped up, the crowd.

What not to ask:
- No X's and O's: no coverages, sets, schemes, pick-and-roll reads or rotations. Ask about the moment, not the play call.
- No injuries in detail, no contracts, trades or off-court controversy.
- Nothing that needs a number he would have to check; use the numbers to frame the moment, not to quiz him.

Order of a good set: open with the biggest moment, then momentum or his own stretch, then the sideline observation, end light or forward-looking (the next game, the crowd, a teammate).`;
