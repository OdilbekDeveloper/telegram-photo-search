import Foundation

/// Pure, deterministic on-device search parser and matcher.
/// Shares identical semantics and JSON test cases with `web/src/search/queryEngine.ts`.
public enum SmartSearchEngine {
    private static let monthMap: [String: Int] = [
        "jan": 1, "january": 1,
        "feb": 2, "february": 2,
        "mar": 3, "march": 3,
        "apr": 4, "april": 4,
        "may": 5,
        "jun": 6, "june": 6,
        "jul": 7, "july": 7,
        "aug": 8, "august": 8,
        "sep": 9, "sept": 9, "september": 9,
        "oct": 10, "october": 10,
        "nov": 11, "november": 11,
        "dec": 12, "december": 12,
    ]

    private static let monthNames: [String] = [
        "January", "February", "March", "April", "May", "June",
        "July", "August", "September", "October", "November", "December",
    ]

    private static let multiWordObjects: [String] = [
        "ice rink",
        "birthday cake",
        "skating rink",
        "ice skating",
    ]

    private static let stopWords: Set<String> = [
        "from", "on", "in", "at", "of", "the", "my", "with", "photos", "pics", "pictures",
    ]

    public static func isWithinOneDayOfBirthday(
        date: CalendarDay,
        birthMonth: Int,
        birthDay: Int
    ) -> Bool {
        let assetEpoch = date.epochDay
        for offsetYear in [date.year - 1, date.year, date.year + 1] {
            let bday = CalendarDay(year: offsetYear, month: birthMonth, day: birthDay).epochDay
            if abs(assetEpoch - bday) <= 1 {
                return true
            }
        }
        return false
    }

    public static func parseQuery(_ rawQuery: String, contactName: String) -> ParsedSmartQuery {
        var working = rawQuery
            .trimmingCharacters(in: .whitespacesAndNewlines)
            .lowercased()
            .replacingOccurrences(of: "\u{2019}", with: "'")
            .replacingOccurrences(of: "\u{2018}", with: "'")
            .replacingOccurrences(of: "`", with: "'")
        working = collapseSpaces(working)

        let normalized = working
        var dateFilters: [SmartDateFilter] = []
        var eventFilter: SmartEventFilter? = nil
        var objectTerms: [String] = []

        if working.isEmpty {
            return ParsedSmartQuery(
                raw: rawQuery,
                normalized: normalized,
                dateFilters: dateFilters,
                eventFilter: eventFilter,
                objectTerms: objectTerms
            )
        }

        // 0. Extract "birthday cake" first so it parses as an object rather than triggering birthday notices
        if replaceRegex(#"\bbirthday\s+cake\b"#, in: &working) {
            objectTerms.append("birthday cake")
            working = collapseSpaces(working)
        }

        // 1. Contact birthday patterns: "<name>'s birthday", "<name> birthday", "her/his/their birthday"
        let cleanContact = contactName.trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
        var contactPatterns: [String] = [
            #"\b(?:her|his|their)\s+(?:birth(?:day)?|bday)\b"#,
        ]
        if !cleanContact.isEmpty {
            let escaped = NSRegularExpression.escapedPattern(for: cleanContact)
            contactPatterns.insert(#"\b\#(escaped)(?:'s|s)?\s+(?:birth(?:day)?|bday)\b"#, at: 0)
        }
        for pattern in contactPatterns {
            if replaceRegex(pattern, in: &working) {
                eventFilter = .contactBirthday
                working = collapseSpaces(working)
                break
            }
        }

        // 2. User birthday pattern (supports live typing prefixes >= 4 chars: birth/birthd/birthda/birthday/bday)
        if eventFilter == nil {
            if replaceRegex(#"\b(?:my\s+)?(?:birthday|birthda|birthd|birth|bday)\b"#, in: &working) {
                eventFilter = .userBirthday
                working = collapseSpaces(working)
            }
        }

        // 3. Relative date phrases
        if replaceRegex(#"\blast\s+week\b"#, in: &working) {
            dateFilters.append(.lastWeek)
        }
        if replaceRegex(#"\blast\s+month\b"#, in: &working) {
            dateFilters.append(.lastMonth)
        }
        if replaceRegex(#"\btoday\b"#, in: &working) {
            dateFilters.append(.today)
        }
        if replaceRegex(#"\byesterday\b"#, in: &working) {
            dateFilters.append(.yesterday)
        }
        working = collapseSpaces(working)

        // 4. Numeric dates: DD.MM(.YYYY) or DD/MM(/YYYY) or MM/DD
        working = extractMatches(pattern: #"\b(\d{1,2})([./])(\d{1,2})(?:[./](\d{4}))?\b"#, in: working) { groups in
            guard let a = Int(groups[1]), let b = Int(groups[3]) else { return false }
            let sep = groups[2]
            let year = groups.count > 4 && !groups[4].isEmpty ? Int(groups[4]) : nil
            var day = a
            var month = b
            if sep != "." && a <= 12 && b > 12 {
                month = a
                day = b
            }
            if (1...12).contains(month) && (1...31).contains(day) {
                dateFilters.append(.monthDay(month: month, day: day, year: year))
                return true
            }
            return false
        }

        // 5. Named Month + Day or Day + Named Month (optional year)
        let monthKeys = monthMap.keys.sorted { $0.count > $1.count }.joined(separator: "|")
        working = extractMatches(
            pattern: #"\b(\#(monthKeys))\s+(\d{1,2})(?:st|nd|rd|th)?(?:\s*,?\s*(\d{4}))?\b"#,
            in: working
        ) { groups in
            guard let month = monthMap[groups[1]], let day = Int(groups[2]), (1...31).contains(day) else {
                return false
            }
            let year = groups.count > 3 && !groups[3].isEmpty ? Int(groups[3]) : nil
            dateFilters.append(.monthDay(month: month, day: day, year: year))
            return true
        }

        working = extractMatches(
            pattern: #"\b(\d{1,2})(?:st|nd|rd|th)?\s+(\#(monthKeys))(?:\s*,?\s*(\d{4}))?\b"#,
            in: working
        ) { groups in
            guard let day = Int(groups[1]), let month = monthMap[groups[2]], (1...31).contains(day) else {
                return false
            }
            let year = groups.count > 3 && !groups[3].isEmpty ? Int(groups[3]) : nil
            dateFilters.append(.monthDay(month: month, day: day, year: year))
            return true
        }

        // 6. Standalone month (+ optional year)
        working = extractMatches(
            pattern: #"\b(\#(monthKeys))(?:\s+(\d{4}))?\b"#,
            in: working
        ) { groups in
            guard let month = monthMap[groups[1]] else { return false }
            let year = groups.count > 2 && !groups[2].isEmpty ? Int(groups[2]) : nil
            dateFilters.append(.month(month: month, year: year))
            return true
        }

        // 7. Standalone 4-digit year (1900...2099)
        working = extractMatches(pattern: #"\b((?:19|20)\d{2})\b"#, in: working) { groups in
            guard let year = Int(groups[1]) else { return false }
            dateFilters.append(.year(year))
            return true
        }

        // 8. Multi-word object/scene phrases (e.g. "ice rink")
        working = collapseSpaces(working)
        for phrase in multiWordObjects {
            let escaped = NSRegularExpression.escapedPattern(for: phrase)
            if replaceRegex(#"\b\#(escaped)\b"#, in: &working) {
                objectTerms.append(phrase)
                working = collapseSpaces(working)
            }
        }

        // 9. Remaining object/scene tokens
        if !working.isEmpty {
            let rawTokens = working.components(separatedBy: CharacterSet(charactersIn: " ,"))
            for token in rawTokens {
                let cleaned = token.trimmingCharacters(in: CharacterSet.alphanumerics.inverted)
                if !cleaned.isEmpty && !stopWords.contains(cleaned) {
                    objectTerms.append(cleaned)
                }
            }
        }

        return ParsedSmartQuery(
            raw: rawQuery,
            normalized: normalized,
            dateFilters: dateFilters,
            eventFilter: eventFilter,
            objectTerms: objectTerms
        )
    }

    public static func search(
        assets: [SmartSearchAsset],
        query rawQuery: String,
        context: SmartSearchContext,
        synonyms: SmartSearchSynonyms = .default
    ) -> SmartSearchResult {
        let accessible = context.limitedAccess ? assets.filter { $0.limitedVisible } : assets
        let parsed = parseQuery(rawQuery, contactName: context.contactName)

        if parsed.normalized.isEmpty {
            return SmartSearchResult(
                parsed: parsed,
                matches: accessible,
                notice: nil,
                totalAccessible: accessible.count
            )
        }

        guard let nowDay = CalendarDay(iso8601Prefix: context.now) else {
            return SmartSearchResult(
                parsed: parsed,
                matches: [],
                notice: nil,
                totalAccessible: accessible.count
            )
        }

        var notice: SmartSearchNotice? = nil
        if parsed.eventFilter == .userBirthday && (context.userBirthMonth == nil || context.userBirthDay == nil) {
            notice = .noUserBirthDate
        }
        if parsed.eventFilter == .contactBirthday && !context.contactBirthDateShared {
            notice = .contactBirthDateNotShared
        }

        let matches = accessible.filter { asset in
            guard let assetDay = CalendarDay(iso8601Prefix: asset.createdAt) else {
                return false
            }
            let visionLabels: [String] = (context.indexingInProgress && !asset.indexedVision) ? [] : asset.labels

            // 1. All date filters must match
            for df in parsed.dateFilters {
                if !matchesDateFilter(assetDay: assetDay, filter: df, nowDay: nowDay) {
                    return false
                }
            }

            // 2. Event filter
            if let event = parsed.eventFilter {
                switch event {
                case .userBirthday:
                    let matchesDate: Bool
                    if let m = context.userBirthMonth, let d = context.userBirthDay {
                        matchesDate = isWithinOneDayOfBirthday(date: assetDay, birthMonth: m, birthDay: d)
                    } else {
                        matchesDate = false
                    }
                    let matchesCake = visionLabels.contains { synonyms.birthdayVisionLabels.contains($0.lowercased()) }
                    if !matchesDate && !matchesCake {
                        return false
                    }

                case .contactBirthday:
                    guard context.contactBirthDateShared,
                          let m = context.contactBirthMonth,
                          let d = context.contactBirthDay else {
                        return false
                    }
                    if !isWithinOneDayOfBirthday(date: assetDay, birthMonth: m, birthDay: d) {
                        return false
                    }
                }
            }

            // 3. All object/scene terms must match
            for term in parsed.objectTerms {
                if !matchesObjectTerm(labels: visionLabels, term: term, synonyms: synonyms) {
                    return false
                }
            }

            return true
        }

        return SmartSearchResult(
            parsed: parsed,
            matches: matches,
            notice: notice,
            totalAccessible: accessible.count
        )
    }

    public static func formatDateSectionLabel(iso: String, nowIso: String) -> String {
        guard let d = CalendarDay(iso8601Prefix: iso),
              let now = CalendarDay(iso8601Prefix: nowIso) else {
            return ""
        }
        let diff = now.epochDay - d.epochDay
        if diff == 0 { return "Today" }
        if diff == 1 { return "Yesterday" }

        let monthName = (1...12).contains(d.month) ? monthNames[d.month - 1] : ""
        if d.year == now.year {
            return "\(monthName) \(d.day)"
        }
        return "\(monthName) \(d.day), \(d.year)"
    }

    public static func groupByDate(
        assets: [SmartSearchAsset],
        nowIso: String
    ) -> [SmartSearchDateGroup] {
        var groups: [SmartSearchDateGroup] = []
        var indexByKey: [String: Int] = [:]

        for asset in assets {
            guard let d = CalendarDay(iso8601Prefix: asset.createdAt) else { continue }
            let key = d.key
            if let existingIndex = indexByKey[key] {
                let current = groups[existingIndex]
                groups[existingIndex] = SmartSearchDateGroup(
                    key: current.key,
                    label: current.label,
                    items: current.items + [asset]
                )
            } else {
                indexByKey[key] = groups.count
                groups.append(SmartSearchDateGroup(
                    key: key,
                    label: formatDateSectionLabel(iso: asset.createdAt, nowIso: nowIso),
                    items: [asset]
                ))
            }
        }
        return groups
    }

    /// Detects whether the last incoming chat message suggests showing a contextual "Birthday" chip.
    public static func shouldSuggestBirthdayChip(lastIncomingMessageText: String?) -> Bool {
        guard let text = lastIncomingMessageText?.lowercased(), !text.isEmpty else {
            return false
        }
        return text.contains("birthday") || text.contains("bday")
    }

    // MARK: - Private helpers

    private static func matchesDateFilter(
        assetDay: CalendarDay,
        filter: SmartDateFilter,
        nowDay: CalendarDay
    ) -> Bool {
        let assetEpoch = assetDay.epochDay
        let nowEpoch = nowDay.epochDay

        switch filter {
        case .today:
            return assetEpoch == nowEpoch
        case .yesterday:
            return assetEpoch == nowEpoch - 1
        case .lastWeek:
            return assetEpoch >= nowEpoch - 7 && assetEpoch <= nowEpoch
        case .lastMonth:
            let targetYear = nowDay.month == 1 ? nowDay.year - 1 : nowDay.year
            let targetMonth = nowDay.month == 1 ? 12 : nowDay.month - 1
            return assetDay.year == targetYear && assetDay.month == targetMonth
        case let .year(year):
            return assetDay.year == year
        case let .month(month, year):
            return assetDay.month == month && (year == nil || assetDay.year == year)
        case let .monthDay(month, day, year):
            return assetDay.month == month && assetDay.day == day && (year == nil || assetDay.year == year)
        }
    }

    private static func matchesObjectTerm(
        labels: [String],
        term: String,
        synonyms: SmartSearchSynonyms
    ) -> Bool {
        let expanded = synonyms.synonymToCanonicalLabels[term]
        let targetSet = expanded.map { Set($0) }

        for rawLabel in labels {
            let label = rawLabel.lowercased()
            let spaced = label.replacingOccurrences(of: "_", with: " ")

            if let targetSet, targetSet.contains(label) {
                return true
            }
            if label == term || spaced == term {
                return true
            }
            if term.count >= 1 {
                if label.hasPrefix(term) || spaced.hasPrefix(term) {
                    return true
                }
                if spaced.split(separator: " ").contains(where: { $0.hasPrefix(term) }) {
                    return true
                }
            }
        }

        if term.count >= 2 && expanded == nil {
            for (synKey, synValues) in synonyms.synonymToCanonicalLabels where synKey.hasPrefix(term) {
                let synSet = Set(synValues)
                if labels.contains(where: { synSet.contains($0.lowercased()) }) {
                    return true
                }
            }
        }

        return false
    }

    private static func collapseSpaces(_ input: String) -> String {
        return input
            .split(whereSeparator: { $0.isWhitespace })
            .joined(separator: " ")
    }

    private static func replaceRegex(_ pattern: String, in text: inout String) -> Bool {
        guard let regex = try? NSRegularExpression(pattern: pattern, options: [.caseInsensitive]) else {
            return false
        }
        let range = NSRange(text.startIndex..<text.endIndex, in: text)
        guard regex.firstMatch(in: text, options: [], range: range) != nil else {
            return false
        }
        text = regex.stringByReplacingMatches(in: text, options: [], range: range, withTemplate: " ")
        return true
    }

    private static func extractMatches(
        pattern: String,
        in input: String,
        onMatch: ([String]) -> Bool
    ) -> String {
        guard let regex = try? NSRegularExpression(pattern: pattern, options: [.caseInsensitive]) else {
            return input
        }
        let nsInput = input as NSString
        let matches = regex.matches(in: input, options: [], range: NSRange(location: 0, length: nsInput.length))
        if matches.isEmpty {
            return input
        }

        var mutable = input
        // Replace from end to start so UTF-16 ranges stay valid
        for match in matches.reversed() {
            var groups: [String] = []
            for idx in 0..<match.numberOfRanges {
                let r = match.range(at: idx)
                if r.location != NSNotFound {
                    groups.append(nsInput.substring(with: r))
                } else {
                    groups.append("")
                }
            }
            if onMatch(groups), let swiftRange = Range(match.range, in: mutable) {
                mutable.replaceSubrange(swiftRange, with: " ")
            }
        }
        return collapseSpaces(mutable)
    }
}
