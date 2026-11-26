import Foundation

public struct CalendarDay: Equatable, Hashable, Sendable, Codable {
    public let year: Int
    public let month: Int // 1...12
    public let day: Int   // 1...31

    public init(year: Int, month: Int, day: Int) {
        self.year = year
        self.month = month
        self.day = day
    }

    public init?(iso8601Prefix string: String) {
        let trimmed = string.trimmingCharacters(in: .whitespacesAndNewlines)
        guard trimmed.count >= 10 else { return nil }
        let prefix = trimmed.prefix(10)
        let parts = prefix.split(separator: "-")
        guard parts.count == 3,
              let y = Int(parts[0]),
              let m = Int(parts[1]),
              let d = Int(parts[2]),
              (1...12).contains(m),
              (1...31).contains(d) else {
            return nil
        }
        self.year = y
        self.month = m
        self.day = d
    }

    public init(date: Date, calendar: Calendar = Calendar.current) {
        let comps = calendar.dateComponents([.year, .month, .day], from: date)
        self.year = comps.year ?? 1970
        self.month = comps.month ?? 1
        self.day = comps.day ?? 1
    }

    public var epochDay: Int {
        var utc = Calendar(identifier: .gregorian)
        utc.timeZone = TimeZone(secondsFromGMT: 0)!
        let comps = DateComponents(year: self.year, month: self.month, day: self.day)
        guard let date = utc.date(from: comps) else { return 0 }
        return Int(floor(date.timeIntervalSince1970 / 86_400.0))
    }

    public var key: String {
        return String(format: "%04d-%02d-%02d", self.year, self.month, self.day)
    }
}

public struct SmartSearchAsset: Equatable, Sendable, Codable {
    public let id: String
    public let createdAt: String
    public let labels: [String]
    public let limitedVisible: Bool
    public let indexedVision: Bool

    public init(
        id: String,
        createdAt: String,
        labels: [String],
        limitedVisible: Bool = true,
        indexedVision: Bool = true
    ) {
        self.id = id
        self.createdAt = createdAt
        self.labels = labels
        self.limitedVisible = limitedVisible
        self.indexedVision = indexedVision
    }
}

public struct SmartSearchContext: Equatable, Sendable {
    public let now: String
    public let userBirthMonth: Int?
    public let userBirthDay: Int?
    public let contactName: String
    public let contactBirthMonth: Int?
    public let contactBirthDay: Int?
    public let contactBirthDateShared: Bool
    public let limitedAccess: Bool
    public let indexingInProgress: Bool

    public init(
        now: String,
        userBirthMonth: Int? = nil,
        userBirthDay: Int? = nil,
        contactName: String = "",
        contactBirthMonth: Int? = nil,
        contactBirthDay: Int? = nil,
        contactBirthDateShared: Bool = false,
        limitedAccess: Bool = false,
        indexingInProgress: Bool = false
    ) {
        self.now = now
        self.userBirthMonth = userBirthMonth
        self.userBirthDay = userBirthDay
        self.contactName = contactName
        self.contactBirthMonth = contactBirthMonth
        self.contactBirthDay = contactBirthDay
        self.contactBirthDateShared = contactBirthDateShared
        self.limitedAccess = limitedAccess
        self.indexingInProgress = indexingInProgress
    }
}

public enum SmartDateFilter: Equatable, Sendable {
    case today
    case yesterday
    case lastWeek
    case lastMonth
    case year(Int)
    case month(month: Int, year: Int?)
    case monthDay(month: Int, day: Int, year: Int?)
}

public enum SmartEventFilter: Equatable, Sendable {
    case userBirthday
    case contactBirthday
}

public struct ParsedSmartQuery: Equatable, Sendable {
    public let raw: String
    public let normalized: String
    public let dateFilters: [SmartDateFilter]
    public let eventFilter: SmartEventFilter?
    public let objectTerms: [String]

    public init(
        raw: String,
        normalized: String,
        dateFilters: [SmartDateFilter],
        eventFilter: SmartEventFilter?,
        objectTerms: [String]
    ) {
        self.raw = raw
        self.normalized = normalized
        self.dateFilters = dateFilters
        self.eventFilter = eventFilter
        self.objectTerms = objectTerms
    }
}

public enum SmartSearchNotice: String, Equatable, Sendable, Codable {
    case noUserBirthDate = "no_user_birthdate"
    case contactBirthDateNotShared = "contact_birthdate_not_shared"
}

public struct SmartSearchResult: Equatable, Sendable {
    public let parsed: ParsedSmartQuery
    public let matches: [SmartSearchAsset]
    public let notice: SmartSearchNotice?
    public let totalAccessible: Int
}

public struct SmartSearchDateGroup: Equatable, Sendable {
    public let key: String
    public let label: String
    public let items: [SmartSearchAsset]
}
