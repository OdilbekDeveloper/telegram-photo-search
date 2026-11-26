# Native iOS Implementation (`ios/`)

This folder contains both the standalone Swift Package (for direct macOS/iOS compilation and cross-platform shared unit testing) and the `changes.patch` targeting the official `TelegramMessenger/Telegram-iOS` repository.

## Structure

- `ios/MediaPickerSmartSearch/` — Standalone Swift Package (`Package.swift`, Swift 5.9+, iOS 15+ / macOS 13+):
  - `Sources/MediaPickerSmartSearch/SmartSearchModels.swift` — Value models (`CalendarDay`, `SmartSearchAsset`, `SmartSearchContext`, `SmartDateFilter`, `SmartEventFilter`, `ParsedSmartQuery`, `SmartSearchNotice`).
  - `Sources/MediaPickerSmartSearch/SmartSearchSynonyms.swift` — Synonym map bridging natural user queries (`cake`, `ice rink`, `keyboard`, `food`, `candles`, etc.) to runtime-verified Vision identifiers via `SmartSearchSynonyms.resolved(supportedVisionIdentifiers:)`.
  - `Sources/MediaPickerSmartSearch/SmartSearchEngine.swift` — Query parser, date/event/object/combined matcher, birthday ±1 day wraparound logic, contextual birthday chip detector, and date-section grouper. Mirrors `web/src/search/queryEngine.ts`.
  - `Sources/MediaPickerSmartSearch/OnDevicePhotoIndexer.swift` — On-device `PhotoKit` + Apple `Vision` (`VNClassifyImageRequest`) actor:
    - Reads dates instantly from `PHAsset.creationDate`.
    - Reads `VNClassifyImageRequest().supportedIdentifiers()` at runtime; never guesses undocumented Vision labels.
    - Processes thumbnails (`299x299`) in small background batches (`12` assets normally; `4` assets under Low Power Mode or `.fair` thermal state; paused under `.serious`/`.critical` thermal state).
    - Caches labels locally on device keyed by `PHAsset.localIdentifier` (invalidated by `modificationDate` or Vision `revision`, excluded from iCloud backups).
    - Sets `PHImageRequestOptions.isNetworkAccessAllowed = false` so iCloud-only photos are never downloaded.
    - Respects `.limited` photo library authorization automatically.
  - `Tests/MediaPickerSmartSearchTests/SmartSearchSharedTests.swift` — Executes all 30 shared cross-platform cases from `shared/search-test-cases.json`, plus year-boundary birthday wraparound, date grouping, and runtime `VNClassifyImageRequest().supportedIdentifiers()` tests.
- `ios/changes.patch` — Unified git patch against `TelegramMessenger/Telegram-iOS` commit `24638bc69bd083981b178dd1e7f921eebbf7fc46` (recorded in `ios/COMMIT.txt`).
  - Adds `submodules/MediaPickerUI/Sources/SmartSearch/*` (`SmartSearchModels.swift`, `SmartSearchSynonyms.swift`, `SmartSearchEngine.swift`, `OnDevicePhotoIndexer.swift`, `MediaPickerSmartSearchOverlayView.swift`).
  - Adds `submodules/MediaPickerUI/Tests/MediaPickerSmartSearchTests.swift` and registers `MediaPickerSmartSearchTests` in `submodules/MediaPickerUI/BUILD`.
  - Wires minimal hooks into `submodules/MediaPickerUI/Sources/MediaPickerScreen.swift`: circular Liquid Glass `"Navigation/Search"` button in `GlassControlPanelComponent`, expanding search overlay, live `PHAsset.fetchAssets(withLocalIdentifiers:options:)` filtering preserving `TGMediaSelectionContext`, and real `TelegramEngine.EngineData.Item.Peer.Birthday(id:)` lookups.

## Applying the patch

From a checkout of `TelegramMessenger/Telegram-iOS` at commit `24638bc69bd083981b178dd1e7f921eebbf7fc46`:

```sh
git apply --check ios/changes.patch
git apply ios/changes.patch
```

## Verification status (honest accounting)

- **Verified via GitHub Actions `macos-15` CI (Run #1 on `db89bbc`, passed)**:
  - `swift build --package-path ios/MediaPickerSmartSearch -Xswiftc -warnings-as-errors` compiled cleanly with zero warnings.
  - `swift test --package-path ios/MediaPickerSmartSearch -Xswiftc -warnings-as-errors` passed all 30 shared JSON test cases, birthday wraparound, date grouping, and runtime `VNClassifyImageRequest().supportedIdentifiers()`.
- **Verified locally and in CI**:
  - All `Telegram-iOS` file paths, symbols, asset names (`Navigation/Search`), `GlassControlPanelComponent`, `TelegramBirthday`, and `EngineData.Item.Peer.Birthday` were inspected directly in `TelegramMessenger/Telegram-iOS` @ `24638bc69bd083981b178dd1e7f921eebbf7fc46`.
  - `git apply --check ios/changes.patch` passed with exit code `0` on a clean checkout of `24638bc69bd083981b178dd1e7f921eebbf7fc46`.
- **Unverified (requires a Mac with Xcode + Bazel)**:
  - Full `Telegram-iOS` Bazel/Xcode app build (including `MediaPickerScreen.swift` UIKit/Display/ComponentFlow hooks) has not been compiled here and requires a Mac set up per `Telegram-iOS` instructions.
