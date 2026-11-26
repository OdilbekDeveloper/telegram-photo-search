import Foundation
import XCTest
@testable import MediaPickerSmartSearch
#if canImport(Vision)
import Vision
#endif

private struct SharedFixture: Decodable {
    let version: Int
    let simulatedNow: String
    let defaultContext: FixtureContext
    let assets: [SmartSearchAsset]
    let cases: [FixtureCase]
}

private struct FixtureContext: Decodable {
    let userBirthMonth: Int?
    let userBirthDay: Int?
    let contactName: String
    let contactBirthMonth: Int?
    let contactBirthDay: Int?
    let contactBirthDateShared: Bool
    let limitedAccess: Bool
    let indexingInProgress: Bool
}

private enum TriState<T: Decodable>: Decodable {
    case absent
    case null
    case value(T)

    init(from decoder: Decoder) throws {
        let container = try decoder.singleValueContainer()
        if container.decodeNil() {
            self = .null
        } else {
            self = .value(try container.decode(T.self))
        }
    }
}

private struct ContextOverrides: Decodable {
    let userBirthMonth: TriState<Int>
    let userBirthDay: TriState<Int>
    let contactBirthDateShared: Bool?
    let limitedAccess: Bool?
    let indexingInProgress: Bool?

    private enum CodingKeys: String, CodingKey {
        case userBirthMonth, userBirthDay, contactBirthDateShared, limitedAccess, indexingInProgress
    }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        if c.contains(.userBirthMonth) {
            self.userBirthMonth = (try c.decodeNil(forKey: .userBirthMonth)) ? .null : .value(try c.decode(Int.self, forKey: .userBirthMonth))
        } else {
            self.userBirthMonth = .absent
        }
        if c.contains(.userBirthDay) {
            self.userBirthDay = (try c.decodeNil(forKey: .userBirthDay)) ? .null : .value(try c.decode(Int.self, forKey: .userBirthDay))
        } else {
            self.userBirthDay = .absent
        }
        self.contactBirthDateShared = try c.decodeIfPresent(Bool.self, forKey: .contactBirthDateShared)
        self.limitedAccess = try c.decodeIfPresent(Bool.self, forKey: .limitedAccess)
        self.indexingInProgress = try c.decodeIfPresent(Bool.self, forKey: .indexingInProgress)
    }
}

private struct FixtureCase: Decodable {
    let name: String
    let query: String
    let contextOverrides: ContextOverrides?
    let expectedIds: [String]
    let expectedNotice: TriState<String>

    private enum CodingKeys: String, CodingKey {
        case name, query, contextOverrides, expectedIds, expectedNotice
    }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        self.name = try c.decode(String.self, forKey: .name)
        self.query = try c.decode(String.self, forKey: .query)
        self.contextOverrides = try c.decodeIfPresent(ContextOverrides.self, forKey: .contextOverrides)
        self.expectedIds = try c.decode([String].self, forKey: .expectedIds)
        if c.contains(.expectedNotice) {
            self.expectedNotice = (try c.decodeNil(forKey: .expectedNotice)) ? .null : .value(try c.decode(String.self, forKey: .expectedNotice))
        } else {
            self.expectedNotice = .absent
        }
    }
}

final class SmartSearchSharedTests: XCTestCase {
    private func loadSharedFixture() throws -> SharedFixture {
        // Resolve shared/search-test-cases.json relative to this Swift test file
        let thisFile = URL(fileURLWithPath: #filePath)
        let repoRoot = thisFile
            .deletingLastPathComponent() // MediaPickerSmartSearchTests
            .deletingLastPathComponent() // Tests
            .deletingLastPathComponent() // MediaPickerSmartSearch
            .deletingLastPathComponent() // ios
            .deletingLastPathComponent() // repo root
        let fixtureURL = repoRoot
            .appendingPathComponent("shared")
            .appendingPathComponent("search-test-cases.json")
        let data = try Data(contentsOf: fixtureURL)
        return try JSONDecoder().decode(SharedFixture.self, from: data)
    }

    func testAllSharedCrossPlatformCases() throws {
        let fixture = try loadSharedFixture()
        XCTAssertGreaterThanOrEqual(fixture.cases.count, 28, "Expected full shared test suite")

        for tc in fixture.cases {
            let base = fixture.defaultContext
            let ov = tc.contextOverrides

            let userBirthMonth: Int?
            switch ov?.userBirthMonth ?? .absent {
            case .absent: userBirthMonth = base.userBirthMonth
            case .null: userBirthMonth = nil
            case let .value(v): userBirthMonth = v
            }

            let userBirthDay: Int?
            switch ov?.userBirthDay ?? .absent {
            case .absent: userBirthDay = base.userBirthDay
            case .null: userBirthDay = nil
            case let .value(v): userBirthDay = v
            }

            let context = SmartSearchContext(
                now: fixture.simulatedNow,
                userBirthMonth: userBirthMonth,
                userBirthDay: userBirthDay,
                contactName: base.contactName,
                contactBirthMonth: base.contactBirthMonth,
                contactBirthDay: base.contactBirthDay,
                contactBirthDateShared: ov?.contactBirthDateShared ?? base.contactBirthDateShared,
                limitedAccess: ov?.limitedAccess ?? base.limitedAccess,
                indexingInProgress: ov?.indexingInProgress ?? base.indexingInProgress
            )

            let result = SmartSearchEngine.search(
                assets: fixture.assets,
                query: tc.query,
                context: context
            )
            let actualIds = result.matches.map(\.id)
            XCTAssertEqual(
                actualIds,
                tc.expectedIds,
                "IDs mismatch for shared case: \(tc.name) (query: \"\(tc.query)\")"
            )

            switch tc.expectedNotice {
            case .absent:
                break
            case .null:
                XCTAssertNil(result.notice, "Expected nil notice for shared case: \(tc.name)")
            case let .value(expected):
                XCTAssertEqual(
                    result.notice?.rawValue,
                    expected,
                    "Notice mismatch for shared case: \(tc.name)"
                )
            }
        }
    }

    func testYearBoundaryBirthdayWraparound() {
        // User birthday Jan 1 -> Dec 31 of previous year and Jan 2 of same year are within +-1 day
        XCTAssertTrue(SmartSearchEngine.isWithinOneDayOfBirthday(
            date: CalendarDay(year: 2025, month: 12, day: 31),
            birthMonth: 1,
            birthDay: 1
        ))
        XCTAssertTrue(SmartSearchEngine.isWithinOneDayOfBirthday(
            date: CalendarDay(year: 2026, month: 1, day: 2),
            birthMonth: 1,
            birthDay: 1
        ))
        XCTAssertFalse(SmartSearchEngine.isWithinOneDayOfBirthday(
            date: CalendarDay(year: 2026, month: 1, day: 3),
            birthMonth: 1,
            birthDay: 1
        ))
    }

    func testContextualBirthdaySuggestionChipDetection() {
        XCTAssertTrue(SmartSearchEngine.shouldSuggestBirthdayChip(
            lastIncomingMessageText: "Can you send me pics from your birthday?"
        ))
        XCTAssertFalse(SmartSearchEngine.shouldSuggestBirthdayChip(
            lastIncomingMessageText: "Are we still going to the ice rink?"
        ))
        XCTAssertFalse(SmartSearchEngine.shouldSuggestBirthdayChip(lastIncomingMessageText: nil))
    }

    func testDateSectionGrouping() throws {
        let fixture = try loadSharedFixture()
        let context = SmartSearchContext(
            now: fixture.simulatedNow,
            userBirthMonth: fixture.defaultContext.userBirthMonth,
            userBirthDay: fixture.defaultContext.userBirthDay,
            contactName: fixture.defaultContext.contactName,
            contactBirthMonth: fixture.defaultContext.contactBirthMonth,
            contactBirthDay: fixture.defaultContext.contactBirthDay,
            contactBirthDateShared: true
        )
        let result = SmartSearchEngine.search(assets: fixture.assets, query: "birthday", context: context)
        let groups = SmartSearchEngine.groupByDate(assets: result.matches, nowIso: fixture.simulatedNow)
        XCTAssertEqual(groups.map(\.label), ["November 26", "July 28", "November 26, 2025"])
        XCTAssertEqual(groups.map { $0.items.count }, [3, 1, 1])
    }

    #if canImport(Vision)
    func testVisionSupportedIdentifiersRuntimeResolution() throws {
        let request = VNClassifyImageRequest()
        let supported = Set(try request.supportedIdentifiers().map { $0.lowercased() })
        XCTAssertFalse(supported.isEmpty, "Vision VNClassifyImageRequest should report supported identifiers")
        let resolved = SmartSearchSynonyms.resolved(supportedVisionIdentifiers: supported)
        XCTAssertFalse(resolved.synonymToCanonicalLabels.isEmpty)
        XCTAssertFalse(resolved.birthdayVisionLabels.isEmpty)
    }
    #endif
}
