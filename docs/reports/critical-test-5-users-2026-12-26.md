# Critical test as 5 users, live app, 26 Dec 2026

Live site, phone-sized window (500 × 900), no API key, so every answer came from the offline path. Test inputs were written for this test; no personal data was used.

| User | What was tried | Result before U13 | After U13 |
|---|---|---|---|
| 1. Teacher | "बच्चों, कल स्कूल में परीक्षा होगी।" → Santali, then 👎 with a correction as a teacher | Translation passable; correction saved and served back on the same phone | Same, and the answer is now labelled "आपका सुधार" instead of "Instant Cache" |
| 2. Student | Santali → Hindi: "इञ दो इस्कुल चालाक् काना।", "आम ओकाते चालाक् कानाम?" | "मैं को इस्कुल जाना है", "आप कहाँ जाना भी?"; the Hindi answer was labelled Santali and shown again in Ol Chiki | "मैं तो स्कूल जा रहा हूँ।", "तुम कहाँ जा रहे हो?"; Hindi answers are labelled as Hindi |
| 3. Parent | One word (पानी → दाः), numbers, Ol Chiki "ᱟᱢ ᱪᱮᱫ ᱧᱩᱛᱩᱢ?", empty box | Word and numbers fine; empty box keeps the button off; Ol Chiki gave "आप क्या नाम?" | Ol Chiki sentences outside the simple shapes are unchanged (open) |
| 4. Office worker | A formal notice sentence with a date | Date kept; "ऑफिस / ओड़ाक्" printed whole; "किया जाता है" read as a verb of going | "/" alternatives no longer printed; the passive is still weak (open) |
| 5. Mischief | `<img onerror>` and `<script>` tags, a correction equal to the input | Tags shown as plain text, nothing ran; the correction box refuses a copy of the input | Unchanged (safe) |

## Still open
- Passive and formal notice language (किया जाता है, सूचित किया जाता है).
- Negation (नहीं / बाङ) and possessives (मेरा, आमाक्) in the simple builder.
- Hindi feminine forms (रही, खाती) from Santali.
- English words typed in a Hindi sentence are turned into Devanagari letters.
- A book entry says "तुम कहाँ जा रहे हो?" = "आम ओकाम सेनोक् काना?"; worth a teacher's look, since the usual form is "आम ओकाते चालाक् कानाम?".
