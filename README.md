# Smart Search in Telegram's iOS Photo Picker

On-device smart search inside Telegram's iOS attachment photo picker: tap the new circular Liquid Glass Search button at the top right of the picker header, type a date, event, or object (`birthday`, `cake`, `cake last week`, `Nov 26`, `26.11`, `ice rink`, `Mariya's birthday`), select results across query changes, and send.

## Why

When a friend asks *"Can you send me pics from your birthday?"*, opening Telegram's photo picker drops you at the top of `Recents`. Photos from even a few days ago are buried under recent everyday shots. Adding instant, privacy-preserving on-device search right inside the picker turns endless scrolling into a two-second flow without leaving Telegram.

## Scope (Version 1)

- **Date and event search**: `today`, `yesterday`, `last week`, `last month`, month names (`November`), month + day (`Nov 26`), numeric dates (`26.11`), years (`2025`), `birthday` (within 1 day of the user's profile birth date in any year, plus photos with birthday cakes or candles), and `her birthday` / `<name>'s birthday` (uses that contact's birth date only if shared).
- **Object and scene search**: `cake`, `keyboard`, `food`, `ice rink`, `coffee`, `cat`, `flowers`, `sunset`, `mountain`, etc., backed by a synonym map over Apple Vision's runtime `supportedIdentifiers()`.
- **Combined queries**: e.g., `cake last week`, `birthday 2025`, `cake her birthday`, `ice rink yesterday`.
- **UX details**:
  - Telegram iOS 26 dark theme with Liquid Glass directional rims and frosted header.
  - Top-right Search button smoothly morphs into a full-width search bar + `Cancel` and opens the keyboard.
  - Contextual suggestion chips: when the last incoming chat message mentions a birthday, a highlighted `Birthday` chip appears first.
  - Results filter live, grouped by date, with smooth FLIP grid animations.
  - Selected photos stay selected with preserved order numbers when the query changes; clearing search returns to `Recents`.
  - Handled edge states: no results, indexing in progress (dates work immediately), limited photo access, and no birth date set (or contact birth date not shared).
- **Future work (out of scope for v1)**: Face recognition and text-in-document / OCR search.

## Privacy

Everything runs 100% on the device. No photo, Vision label, birth date, or search query is ever uploaded to any server. PhotoKit image requests set `isNetworkAccessAllowed = false` so iCloud-only photos are never downloaded during indexing.

## Repository Contents

- `web/` — Working Vite + TypeScript replica of the Telegram iOS 26 dark chat screen and photo picker.
  - **Note on simulated recognition**: Because browsers do not expose Apple PhotoKit or Apple Vision, the web demo uses pre-labelled sample photo metadata in `web/public/photos/manifest.json` to simulate on-device recognition. All sample photos are generated synthetic or Wikimedia Commons license-free images (see `web/public/photos/CREDITS.md`).
- `video/` — Frame-exact Playwright (virtual clock) + `ffmpeg` recorder (`video/record.mjs`) and final demo video (`video/demo.mp4`: `1080x1080`, `60 fps`, `H.264`, `yuv420p`, `29.5s`, seamless loop).
- `shared/search-test-cases.json` — 30 cross-platform test cases executed identically by both TypeScript (`web/`) and Swift (`ios/`).
- `ios/MediaPickerSmartSearch/` — Standalone Swift Package (`Package.swift`) containing the query parser, synonym map, matcher, on-device PhotoKit + Apple Vision (`VNClassifyImageRequest`) batch indexer, and XCTest suite reading `shared/search-test-cases.json`.
- `ios/changes.patch` — Minimal unified patch for `TelegramMessenger/Telegram-iOS` pinned to commit `24638bc69bd083981b178dd1e7f921eebbf7fc46` (recorded in `ios/COMMIT.txt`).
- `.github/workflows/verify.yml` — GitHub Actions CI running web tests/build, macOS Swift build & tests (`macos-15`), and `git apply --check ios/changes.patch`.

## Running Locally

### 1. Interactive Web Replica
```sh
npm --prefix web install
npm run dev
```
Open `http://127.0.0.1:5173/` (desktop displays a `390x844` phone frame plus a side panel to toggle edge states; at `390x844` viewport it renders full-bleed).

### 2. Shared Cross-Platform Query Tests (TypeScript)
```sh
npm --prefix web test
npm --prefix web run build
```

### 3. Re-record Demo Video (`video/demo.mp4`)
```sh
npm --prefix video install
npm --prefix web run build
npm --prefix video run record
```

### 4. Swift Package Build & Shared Tests (macOS)
```sh
swift test --package-path ios/MediaPickerSmartSearch -Xswiftc -warnings-as-errors
```

### 5. Apply Patch to `Telegram-iOS`
From a checkout of `TelegramMessenger/Telegram-iOS` at commit `24638bc69bd083981b178dd1e7f921eebbf7fc46`:
```sh
git apply --check ios/changes.patch
git apply ios/changes.patch
```

### 6. Build Submission Zip
```sh
npm run bundle
```
Outputs `submission/telegram-smart-photo-search.zip` containing only clean deliverable files (excluding `node_modules` and `reference/`).

## Verification Status

Built on a Windows machine without a local Mac, so verification is split clearly:

- **Verified locally**:
  - `npm --prefix web test`: 30/30 shared JSON test cases passed.
  - `npm --prefix web run build`: `tsc --noEmit && vite build` passed with zero errors.
  - Browser verification at `390x844`: chat, picker, search expansion, chips, iOS keyboard, persistent multi-selection, album sending, and all 4 edge states verified with zero console errors or broken images.
  - `video/demo.mp4`: verified via `ffprobe` (`1080x1080`, `60 fps`, `H.264 / yuv420p`, `29.5s`, `1770` frames) and decoded frame inspection.
  - `git apply --check ios/changes.patch`: exited with code `0` against a clean checkout of `TelegramMessenger/Telegram-iOS` @ `24638bc69bd083981b178dd1e7f921eebbf7fc46`.
- **Verified via GitHub Actions `macos-15` runner (Run #1 on `db89bbc`, passed)**:
  - `swift build` and `swift test` for `ios/MediaPickerSmartSearch/` (`-warnings-as-errors`), passing all 30 shared JSON test cases, birthday wraparound, date grouping, and live Apple Vision `VNClassifyImageRequest().supportedIdentifiers()`.
  - `web-verify` (30/30 shared tests + TypeScript build) and `telegram-ios-patch-check` (`git apply --check ios/changes.patch` on `24638bc69bd083981b178dd1e7f921eebbf7fc46`) also passed in CI.
- **Unverified (requires a Mac with Xcode + Bazel)**:
  - Full `TelegramMessenger/Telegram-iOS` app build including the UIKit/ComponentFlow wiring hooks inside `MediaPickerScreen.swift` and `MediaPickerSmartSearchOverlayView.swift`.
