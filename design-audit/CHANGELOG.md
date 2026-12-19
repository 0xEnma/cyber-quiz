# Evalora portal redesign

- Candidate registration uses a plain masthead with the saved ticket settings and a localized fallback. Registration retains the existing acknowledgement and disclosure.
- Questions use larger answer rows, a sticky action bar and a warning icon when time runs low. Completion uses distinct text, colour and symbols for success, timeout and a failed save.
- Admin tools appear in workflow order, with PIN settings last. Results tables scroll within their containers. The custom field live preview was removed.
- Both pages use local IBM Plex font subsets and a shared Lucide sprite. The shared stylesheet defines colour, spacing, typography, focus and reduced motion rules.
- Translation updates in language.js target the language and start button label spans and the quiz footer. The timer refreshes its displayed language on a toggle.

## Verification

The before and after directories contain Playwright captures at 390, 768 and 1440 pixels with sample data. Candidate captures include English and Hindi. Admin uses the existing English interface in both browser locales. The after captures also include low time, timeout and save error. The final directory detector run exited successfully. Its static analysis has limited coverage of dynamically rendered elements.
