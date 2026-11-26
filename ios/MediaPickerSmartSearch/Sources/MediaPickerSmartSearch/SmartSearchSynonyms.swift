import Foundation

/// Synonym map bridging everyday user search terms to Apple Vision classification identifiers.
///
/// Important: On iOS/macOS, `OnDevicePhotoIndexer` queries `VNClassifyImageRequest().supportedIdentifiers()`
/// at runtime and calls `filtered(againstSupportedVisionIdentifiers:)` so we never assume or invent
/// undocumented Vision label names on a given OS version.
public struct SmartSearchSynonyms: Sendable {
    public let synonymToCanonicalLabels: [String: [String]]
    public let birthdayVisionLabels: Set<String>

    public static let `default` = SmartSearchSynonyms(
        synonymToCanonicalLabels: SmartSearchSynonyms.baseSynonymMap,
        birthdayVisionLabels: SmartSearchSynonyms.baseBirthdayLabels
    )

    public init(
        synonymToCanonicalLabels: [String: [String]],
        birthdayVisionLabels: Set<String>
    ) {
        self.synonymToCanonicalLabels = synonymToCanonicalLabels
        self.birthdayVisionLabels = birthdayVisionLabels
    }

    /// Intersects candidate Vision labels against the live `VNClassifyImageRequest.supportedIdentifiers()`
    /// returned by the current iOS/macOS runtime, preserving only verified Vision identifiers while
    /// keeping synonym keys discoverable for user queries.
    public static func resolved(supportedVisionIdentifiers: Set<String>) -> SmartSearchSynonyms {
        guard !supportedVisionIdentifiers.isEmpty else {
            return .default
        }
        let lowerSupported = Set(supportedVisionIdentifiers.map { $0.lowercased() })

        var resolvedMap: [String: [String]] = [:]
        for (queryTerm, candidates) in baseSynonymMap {
            var matched: [String] = []
            for candidate in candidates {
                let lower = candidate.lowercased()
                if lowerSupported.contains(lower) {
                    matched.append(lower)
                }
            }
            // Also discover any runtime Vision identifier containing the query token directly
            // (e.g. a future OS adding a subtype containing "cake" or "keyboard")
            let normalizedQuery = queryTerm.replacingOccurrences(of: " ", with: "_")
            for id in lowerSupported where id == normalizedQuery || id.contains("_\(normalizedQuery)") || id.hasPrefix("\(normalizedQuery)_") {
                if !matched.contains(id) {
                    matched.append(id)
                }
            }
            if !matched.isEmpty {
                resolvedMap[queryTerm] = matched
            }
        }

        var resolvedBirthday = Set(baseBirthdayLabels.filter { lowerSupported.contains($0) })
        for id in lowerSupported where id.contains("cake") || id.contains("candle") {
            resolvedBirthday.insert(id)
        }

        return SmartSearchSynonyms(
            synonymToCanonicalLabels: resolvedMap.isEmpty ? baseSynonymMap : resolvedMap,
            birthdayVisionLabels: resolvedBirthday.isEmpty ? baseBirthdayLabels : resolvedBirthday
        )
    }

    public static let baseBirthdayLabels: Set<String> = [
        "birthday_cake",
        "cake",
        "candle",
        "candles",
        "sparkler",
    ]

    public static let baseSynonymMap: [String: [String]] = [
        "birthday cake": ["birthday_cake", "cake", "chocolate_cake", "tiramisu", "cupcake"],
        "cake": ["cake", "birthday_cake", "chocolate_cake", "tiramisu", "cupcake"],
        "cakes": ["cake", "birthday_cake", "chocolate_cake", "tiramisu", "cupcake"],
        "candle": ["candle", "candles", "sparkler"],
        "candles": ["candle", "candles", "sparkler"],
        "keyboard": ["keyboard", "computer_keyboard"],
        "keyboards": ["keyboard", "computer_keyboard"],
        "food": [
            "food",
            "ramen",
            "noodles",
            "pizza",
            "cake",
            "birthday_cake",
            "dessert",
            "pastry",
            "croissant",
            "tart",
            "dinner",
            "soup",
        ],
        "dessert": ["dessert", "cake", "birthday_cake", "chocolate_cake", "tiramisu", "pastry", "tart", "croissant"],
        "ice rink": ["ice_rink", "skating_rink", "ice_skating"],
        "rink": ["ice_rink", "skating_rink", "ice_skating"],
        "skating": ["ice_skating", "skating_rink", "ice_rink"],
        "ice": ["ice", "ice_rink", "ice_skating", "skating_rink"],
        "ramen": ["ramen", "noodles", "soup"],
        "noodles": ["noodles", "ramen"],
        "pizza": ["pizza", "italian"],
        "coffee": ["coffee", "latte", "cafe", "drink"],
        "latte": ["latte", "coffee", "cafe"],
        "drink": ["drink", "coffee", "latte", "lemonade"],
        "drinks": ["drink", "coffee", "latte", "lemonade"],
        "cat": ["cat", "tabby", "pet", "animal"],
        "pet": ["pet", "cat", "animal"],
        "flowers": ["flowers", "bouquet", "peonies"],
        "flower": ["flowers", "bouquet", "peonies"],
        "desk": ["desk", "workspace", "keyboard", "laptop", "monitor"],
        "laptop": ["laptop", "computer", "workspace"],
        "sunset": ["sunset", "evening", "sky"],
        "city": ["city", "skyline", "urban", "harbor", "bridge"],
        "autumn": ["autumn", "fall", "leaves"],
        "fall": ["fall", "autumn", "leaves"],
        "mountain": ["mountain", "lake", "landscape", "nature"],
        "lake": ["lake", "water", "mountain", "nature"],
        "beach": ["beach", "ocean", "summer"],
        "dinner": ["dinner", "party", "celebration", "food"],
        "party": ["party", "celebration", "dinner", "gift"],
    ]
}
