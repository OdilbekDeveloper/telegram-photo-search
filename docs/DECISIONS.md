# Locked Project Decisions

- **Contact**: Mariya, birth date July 28 (shared, enables "her birthday" and "Mariya's birthday"). Generic generated avatar.
- **User profile**: Birth date Nov 26.
- **Simulated current date**: Dec 2, 2026 (so Nov 26 is "last week" and also matches "birthday", "Nov 26", "26.11", "November", "cake last week").
- **Language**: English for all chat messages and UI.
- **Sample gallery**: Generated realistic license-free sample photos with `manifest.json` of dates and labels.
- **Recents grid**: 3-column layout with the 2-row top-left camera preview tile (matching Telegram iOS).
- **Search header & keyboard**: Tapping Search morphs the header into a full-width search bar with Cancel and opens a realistic iOS 26 dark keyboard overlay (also accepts real hardware typing).
- **Suggestion chips**: "Birthday" first when the last incoming message mentions birthday, plus 2-3 quick chips ("Last week", "Cake").
- **Edge states preview**: Small toggle switches outside the iPhone frame on desktop (hidden automatically in video recording mode) for indexing in progress, limited photo access, and no birth date set.
- **Demo video (Phase 3)**: 1080x1080, 60 fps, H.264, 25-35s, clean iPhone frame on a soft dark blue-purple gradient, no text captions, visible touch circle, gentle zoom on key taps, seamless loop.
- **macOS Swift CI (Phases 4-5)**: User will push to GitHub so GitHub Actions macOS runner compiles and runs Swift package tests.
