#if canImport(Photos) && canImport(Vision)
import Foundation
import Photos
import Vision
#if canImport(UIKit)
import UIKit
#elseif canImport(AppKit)
import AppKit
#endif

public struct PhotoIndexingProgress: Equatable, Sendable {
    public let indexedCount: Int
    public let totalCount: Int
    public let isRunning: Bool
    public let isPausedForThermals: Bool
    public let isLimitedAccess: Bool

    public var fractionCompleted: Double {
        guard totalCount > 0 else { return 1.0 }
        return min(1.0, Double(indexedCount) / Double(totalCount))
    }
}

public struct CachedVisionRecord: Codable, Equatable, Sendable {
    public let localIdentifier: String
    public let modificationTimestamp: TimeInterval
    public let labels: [String]
}

private struct PersistedVisionCache: Codable {
    let visionRevision: Int
    var records: [String: CachedVisionRecord]
}

private final class ResumeOnceFlag: @unchecked Sendable {
    private let lock = NSLock()
    private var didResume = false

    func tryClaim() -> Bool {
        self.lock.lock()
        defer { self.lock.unlock() }
        if self.didResume { return false }
        self.didResume = true
        return true
    }
}

/// On-device PhotoKit + Apple Vision indexer for Telegram's media picker.
///
/// Privacy & resource guarantees:
/// - Runs 100% locally on device; zero network requests, zero uploads.
/// - Sets `PHImageRequestOptions.isNetworkAccessAllowed = false` so iCloud-only photos are never downloaded.
/// - Queries `VNClassifyImageRequest().supportedIdentifiers()` at runtime instead of hardcoding guessed labels.
/// - Processes in small batches, caches labels by `PHAsset.localIdentifier`, respects `.limited` photo access,
///   and throttles or pauses under Low Power Mode or elevated `ProcessInfo.thermalState`.
public actor OnDevicePhotoIndexer {
    private let cacheURL: URL
    private let confidenceThreshold: VNConfidence
    private let maxLabelsPerAsset: Int
    private let targetThumbnailSize = CGSize(width: 299.0, height: 299.0)

    private var supportedIdentifiers: Set<String> = []
    private var resolvedSynonyms: SmartSearchSynonyms = .default
    private var cache: [String: CachedVisionRecord] = [:]
    private var visionRevision: Int = VNClassifyImageRequest.currentRevision
    private var activeTask: Task<Void, Never>?
    private var currentProgress = PhotoIndexingProgress(
        indexedCount: 0,
        totalCount: 0,
        isRunning: false,
        isPausedForThermals: false,
        isLimitedAccess: false
    )

    public init(
        cacheDirectory: URL? = nil,
        confidenceThreshold: VNConfidence = 0.25,
        maxLabelsPerAsset: Int = 12
    ) {
        let baseDir = cacheDirectory
            ?? FileManager.default.urls(for: .cachesDirectory, in: .userDomainMask).first
            ?? FileManager.default.temporaryDirectory
        self.cacheURL = baseDir.appendingPathComponent("MediaPickerSmartSearchIndex.json")
        self.confidenceThreshold = confidenceThreshold
        self.maxLabelsPerAsset = maxLabelsPerAsset
    }

    /// Loads the runtime Vision supported identifier list and disk cache.
    public func prepare() {
        let request = VNClassifyImageRequest()
        self.visionRevision = request.revision
        if let supported = try? request.supportedIdentifiers() {
            self.supportedIdentifiers = Set(supported.map { $0.lowercased() })
            self.resolvedSynonyms = SmartSearchSynonyms.resolved(supportedVisionIdentifiers: self.supportedIdentifiers)
        }
        self.loadCacheFromDisk()
    }

    public func synonyms() -> SmartSearchSynonyms {
        return self.resolvedSynonyms
    }

    public func progress() -> PhotoIndexingProgress {
        return self.currentProgress
    }

    public func cachedLabels(for localIdentifier: String) -> [String]? {
        return self.cache[localIdentifier]?.labels
    }

    /// Builds searchable snapshots immediately using PhotoKit `creationDate` + any already-cached Vision labels.
    /// Date searches work instantaneously even before Vision classification finishes.
    public func snapshotAssets(from fetchResult: PHFetchResult<PHAsset>) -> [SmartSearchAsset] {
        let formatter = ISO8601DateFormatter()
        formatter.formatOptions = [.withInternetDateTime]

        var output: [SmartSearchAsset] = []
        output.reserveCapacity(fetchResult.count)

        for idx in 0..<fetchResult.count {
            let asset = fetchResult.object(at: idx)
            let createdDate = asset.creationDate ?? Date(timeIntervalSince1970: 0)
            let record = self.cache[asset.localIdentifier]
            output.append(SmartSearchAsset(
                id: asset.localIdentifier,
                createdAt: formatter.string(from: createdDate),
                labels: record?.labels ?? [],
                limitedVisible: true,
                indexedVision: record != nil
            ))
        }
        return output
    }

    public func cancelIndexing() {
        self.activeTask?.cancel()
        self.activeTask = nil
    }

    /// Starts throttled background Vision classification for any uncached assets in `fetchResult`.
    /// Automatically respects `.limited` access, Low Power Mode, and `ProcessInfo.thermalState`.
    public func startBackgroundIndexing(
        fetchResult: PHFetchResult<PHAsset>,
        onProgress: (@Sendable (PhotoIndexingProgress) -> Void)? = nil
    ) {
        self.cancelIndexing()
        self.prepare()

        let authStatus = PHPhotoLibrary.authorizationStatus(for: .readWrite)
        let isLimited = (authStatus == .limited)
        guard authStatus == .authorized || authStatus == .limited else {
            self.currentProgress = PhotoIndexingProgress(
                indexedCount: 0,
                totalCount: 0,
                isRunning: false,
                isPausedForThermals: false,
                isLimitedAccess: false
            )
            onProgress?(self.currentProgress)
            return
        }

        // Collect assets newest-first so recent photos become object-searchable first
        var assets: [PHAsset] = []
        assets.reserveCapacity(fetchResult.count)
        for idx in stride(from: fetchResult.count - 1, through: 0, by: -1) {
            assets.append(fetchResult.object(at: idx))
        }

        let total = assets.count
        var alreadyCached = 0
        var pending: [PHAsset] = []
        for asset in assets {
            let modTs = asset.modificationDate?.timeIntervalSince1970 ?? 0
            if let existing = self.cache[asset.localIdentifier],
               abs(existing.modificationTimestamp - modTs) < 1.0 {
                alreadyCached += 1
            } else {
                pending.append(asset)
            }
        }

        self.currentProgress = PhotoIndexingProgress(
            indexedCount: alreadyCached,
            totalCount: total,
            isRunning: !pending.isEmpty,
            isPausedForThermals: false,
            isLimitedAccess: isLimited
        )
        onProgress?(self.currentProgress)

        guard !pending.isEmpty else { return }

        self.activeTask = Task.detached(priority: .utility) { [weak self] in
            guard let self else { return }
            await self.processPendingAssets(
                pending: pending,
                initialIndexed: alreadyCached,
                total: total,
                isLimited: isLimited,
                onProgress: onProgress
            )
        }
    }

    private func processPendingAssets(
        pending: [PHAsset],
        initialIndexed: Int,
        total: Int,
        isLimited: Bool,
        onProgress: (@Sendable (PhotoIndexingProgress) -> Void)?
    ) async {
        var indexed = initialIndexed
        var cursor = 0

        while cursor < pending.count {
            if Task.isCancelled { break }

            let thermal = ProcessInfo.processInfo.thermalState
            if thermal == .serious || thermal == .critical {
                self.currentProgress = PhotoIndexingProgress(
                    indexedCount: indexed,
                    totalCount: total,
                    isRunning: false,
                    isPausedForThermals: true,
                    isLimitedAccess: isLimited
                )
                onProgress?(self.currentProgress)
                try? await Task.sleep(nanoseconds: 2_500_000_000)
                continue
            }

            let isLowPower = ProcessInfo.processInfo.isLowPowerModeEnabled
            let batchSize = (isLowPower || thermal == .fair) ? 4 : 12
            let cooldownNs: UInt64 = (isLowPower || thermal == .fair) ? 650_000_000 : 80_000_000

            let batchEnd = min(pending.count, cursor + batchSize)
            let batch = pending[cursor..<batchEnd]
            var dirty = false

            for asset in batch {
                if Task.isCancelled { break }
                if let cgImage = await self.requestLocalThumbnail(for: asset) {
                    let labels = self.classify(cgImage: cgImage)
                    let modTs = asset.modificationDate?.timeIntervalSince1970 ?? 0
                    self.cache[asset.localIdentifier] = CachedVisionRecord(
                        localIdentifier: asset.localIdentifier,
                        modificationTimestamp: modTs,
                        labels: labels
                    )
                    dirty = true
                }
                indexed += 1
            }

            if dirty {
                self.saveCacheToDisk()
            }

            cursor = batchEnd
            self.currentProgress = PhotoIndexingProgress(
                indexedCount: indexed,
                totalCount: total,
                isRunning: cursor < pending.count,
                isPausedForThermals: false,
                isLimitedAccess: isLimited
            )
            onProgress?(self.currentProgress)

            if cursor < pending.count {
                try? await Task.sleep(nanoseconds: cooldownNs)
            }
        }
    }

    private func requestLocalThumbnail(for asset: PHAsset) async -> CGImage? {
        return await withCheckedContinuation { continuation in
            let options = PHImageRequestOptions()
            options.isNetworkAccessAllowed = false // Strict guarantee: never download from iCloud
            options.deliveryMode = .fastFormat
            options.resizeMode = .fast
            options.isSynchronous = false

            let once = ResumeOnceFlag()
            PHImageManager.default().requestImage(
                for: asset,
                targetSize: self.targetThumbnailSize,
                contentMode: .aspectFill,
                options: options
            ) { image, _ in
                guard once.tryClaim() else { return }
                #if canImport(UIKit)
                continuation.resume(returning: image?.cgImage)
                #elseif canImport(AppKit)
                if let image {
                    var rect = CGRect(origin: .zero, size: image.size)
                    continuation.resume(returning: image.cgImage(forProposedRect: &rect, context: nil, hints: nil))
                } else {
                    continuation.resume(returning: nil)
                }
                #else
                continuation.resume(returning: nil)
                #endif
            }
        }
    }

    private func classify(cgImage: CGImage) -> [String] {
        let request = VNClassifyImageRequest()
        let handler = VNImageRequestHandler(cgImage: cgImage, options: [:])
        do {
            try handler.perform([request])
            guard let observations = request.results else { return [] }
            let filtered = observations
                .filter { $0.confidence >= self.confidenceThreshold }
                .prefix(self.maxLabelsPerAsset)
                .map { $0.identifier.lowercased() }
            if !self.supportedIdentifiers.isEmpty {
                return filtered.filter { self.supportedIdentifiers.contains($0) }
            }
            return Array(filtered)
        } catch {
            return []
        }
    }

    private func loadCacheFromDisk() {
        guard let data = try? Data(contentsOf: self.cacheURL),
              let persisted = try? JSONDecoder().decode(PersistedVisionCache.self, from: data),
              persisted.visionRevision == self.visionRevision else {
            self.cache = [:]
            return
        }
        self.cache = persisted.records
    }

    private func saveCacheToDisk() {
        let persisted = PersistedVisionCache(
            visionRevision: self.visionRevision,
            records: self.cache
        )
        guard let data = try? JSONEncoder().encode(persisted) else { return }
        try? data.write(to: self.cacheURL, options: [.atomic])
        var values = URLResourceValues()
        values.isExcludedFromBackup = true
        var mutableURL = self.cacheURL
        try? mutableURL.setResourceValues(values)
    }
}
#endif
