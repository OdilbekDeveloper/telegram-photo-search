// swift-tools-version: 5.9
import PackageDescription

let package = Package(
    name: "MediaPickerSmartSearch",
    platforms: [
        .iOS(.v15),
        .macOS(.v13),
    ],
    products: [
        .library(
            name: "MediaPickerSmartSearch",
            targets: ["MediaPickerSmartSearch"]
        ),
    ],
    targets: [
        .target(
            name: "MediaPickerSmartSearch",
            path: "Sources/MediaPickerSmartSearch"
        ),
        .testTarget(
            name: "MediaPickerSmartSearchTests",
            dependencies: ["MediaPickerSmartSearch"],
            path: "Tests/MediaPickerSmartSearchTests"
        ),
    ]
)
