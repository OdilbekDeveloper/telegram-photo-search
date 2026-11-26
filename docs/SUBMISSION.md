# Telegram @designers Submission Copy

## Short pitch (ready to paste with video/demo.mp4)

**Smart Search in Telegram's Photo Picker (iOS)**

When someone asks for photos from your birthday or last weekend, finding them in Recents means scrolling through dozens of unrelated shots. This concept adds a circular Liquid Glass Search button to the top right of Telegram's iOS 26 photo picker.

**What works in v1:**
- Smooth expansion from the Search button into a full-width Liquid Glass search bar with contextual chips (shows a "Birthday" chip when the last incoming message mentions a birthday).
- Live on-device search by dates and events (`today`, `yesterday`, `last week`, `last month`, `November`, `Nov 26`, `26.11`, `2025`, `birthday`, `her birthday` / `<name>'s birthday` only when shared), objects and scenes (`cake`, `keyboard`, `food`, `ice rink`), and combined queries (`cake last week`).
- Results group by date with FLIP grid animations; selected photos stay selected across query changes; clearing returns to Recents.
- Full edge-case handling: no results, indexing in progress (dates work immediately), limited photo access, and no birth date set.

**100% on-device privacy:**
- iOS implementation uses PhotoKit `creationDate` + Apple Vision `VNClassifyImageRequest` (reading `supportedIdentifiers()` at runtime with a synonym map), throttled background batch indexing cached locally by `asset.localIdentifier`, `isNetworkAccessAllowed = false` (no iCloud downloads), and thermal / Low Power Mode backoff. Nothing leaves the device.
- Future work: face recognition and text-in-document search.

**Included code & deliverables:**
- Repository & verified macOS CI: https://github.com/OdilbekDeveloper/telegram-photo-search
- `video/demo.mp4`: 1080x1080, 60 fps H.264 seamless-loop demo captured from the working prototype.
- `web/`: Working Vite + TypeScript interactive replica (uses pre-labelled metadata to simulate on-device Vision recognition in the browser).
- `ios/MediaPickerSmartSearch/`: Standalone Swift package with query engine, Vision + PhotoKit indexer, and unit tests sharing 30 JSON test cases with TypeScript (`shared/search-test-cases.json`) — compiled and tested on GitHub Actions `macos-15` with `-warnings-as-errors`.
- `ios/changes.patch`: Clean git patch against `TelegramMessenger/Telegram-iOS` commit `24638bc69bd083981b178dd1e7f921eebbf7fc46` (`git apply --check` verified). Full `Telegram-iOS` Bazel/Xcode app compilation requires further Mac setup.
