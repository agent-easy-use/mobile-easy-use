import Foundation

@inline(never)
private func debuggerTouch(_ value: inout Int, _ label: inout String, _ query: inout String?, _ page: inout Int?) {}

@objc(APIDebuggerSwiftFixture)
@objcMembers
public final class APIDebuggerSwiftFixture: NSObject {
    public dynamic var field = 5
    public dynamic var tail = 0
    public dynamic var result = 0

    @inline(never)
    public dynamic func calculate(_ input: Int) -> Int {
        var price = input
        var label = "hello 世界"
        var query: String? = nil
        let object = NSNumber(value: 42)
        var empty: Int? = nil
        debuggerTouch(&price, &label, &query, &empty) // BP_SWIFT_VALUE
        tail += 1
        result = price + field + (empty ?? 0) + (query?.count ?? 0) + (label == "banana" ? 1 : 0)
        withExtendedLifetime((label, object, empty)) {}
        return result
    }

    @inline(never)
    public dynamic func performVoid() {
        tail += 1 // BP_SWIFT_VOID
    }
}
