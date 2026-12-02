import Foundation

@objc(APILogSwiftFixture)
public final class APILogSwiftFixture: NSObject {
    @objc public static func emitLogs() {
        NSLog("[MEU.ApiDemo] swift object=%@ integer=%d float=%.2f", "value", 42, 1.25)
        NSLog("[%@]swift-dynamic value=%d", "MEU.ApiDemo", 7)
    }
}
