# PROJECT: Smart Search in Telegram's photo picker

You are my senior iOS + web engineer and motion designer. I am submitting a concept
to Telegram's @designers. They accept only working, ready-to-implement code plus a
demo video of the feature in action. Static mockups or video without real code are
rejected.

## The idea
A friend asks: "Can you send me pics from your birthday?"
I tap the attachment button, tap a new Search button at the top right of the photo
picker, type "birthday" (or a date, or "cake"), select the results and send.
It should feel as easy as search in Google Photos.

## Scope of version 1 (do not add more)
1. Date and event search: today, yesterday, last week, last month, "November",
   "Nov 26", "26.11", "2025", "birthday".
2. Object and scene search: cake, keyboard, food, ice rink, etc.
3. Combined queries such as "cake last week".
Out of scope: face recognition and text-in-document search. Mention them only as
future work.

## UX rules
- Match Telegram iOS (iOS 26 style, dark theme). Study reference/ first.
- Picker header: close button left, "Recents" centre, new Search button right.
- Search button expands smoothly into a search field and opens the keyboard.
- Results filter live, grouped by date, with a smooth grid animation.
- Selected photos stay selected when the query changes.
- Clearing the search returns to Recents.
- Suggestion chips: if the last incoming message mentions a birthday, show a
  "Birthday" chip.
- "birthday" means: photos within 1 day of the user's birth date from their profile
  (any year), plus photos containing a birthday cake or candles.
- "her birthday" or "<name>'s birthday" uses that contact's birth date, only if shared.
- Handle: no results, indexing in progress, limited photo access, no birth date set.

## Privacy
Everything runs on the device. No photo, label or query is uploaded anywhere.

## Deliverables
A) web/ : Vite + TypeScript replica of the chat screen and picker where the feature
   really works. Use license-free or generated sample photos with a manifest.json of
   dates and labels. Use fictional contacts. No personal data. The README must say
   the web demo uses pre-labelled data to simulate on-device recognition.
B) video/ : demo.mp4, 1080x1080, 60 fps, H.264, 25-35 seconds. iPhone frame on a
   soft gradient, visible touch circle, gentle zoom on key taps, seamless loop that
   starts and ends in the chat. Record frame by frame with Playwright (virtual clock)
   and ffmpeg. Story: friend asks for birthday photos > attach > Search > type
   "birthday" > select 3 > send > friend replies > loop. Briefly show "cake" too.
C) ios/ : Swift for the official TelegramMessenger/Telegram-iOS repo.
   - Dates from PhotoKit creationDate.
   - Objects from Apple Vision VNClassifyImageRequest. Read supportedIdentifiers()
     and never guess label names. Keep a synonym map.
   - Background indexing in small batches, cached by asset localIdentifier, no
     iCloud downloads, respect limited access, battery and heat.
   - Put query parsing and matching in a standalone Swift package with unit tests.
     TypeScript and Swift must share the same JSON test cases.
   - Find the real media picker files by reading the source. Do not invent paths or
     APIs. Record the commit hash and deliver changes.patch that passes
     "git apply --check".

## My constraints
I have Windows only, no Mac. Use a GitHub Actions macOS runner to compile and test
the Swift package. A full Telegram app build needs further Mac work. Never claim
something compiled or was tested unless it actually was. State clearly what is
unverified.

## Phases (stop after each one and wait for my approval)
1. Replica: chat screen, picker, Search button, static grid
2. Search behaviour and animations
3. Demo video recorder and final video
4. Swift code and patch
5. macOS compile checks, README, submission package

## Your task now
1. Save this whole brief to docs/BRIEF.md.
2. Study the files in reference/. For approach only (do not copy their code), look at
   github.com/Mulhimfy/telegram-design-concepts and
   github.com/patsoooo/Telegram-Annotations
3. If something blocks you, ask me at most 3 questions.
4. Show a short plan for Phase 1 and wait for my approval.
5. Then build Phase 1 only. It must run with "npm run dev". Check it in the browser
   at 390x844, show me screenshots, explain in simple words what you built, and stop.
