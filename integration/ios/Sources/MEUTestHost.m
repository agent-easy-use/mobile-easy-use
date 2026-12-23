#import <XCTest/XCTest.h>

// XCTest owns the host process. Keep its main run loop available to UIKit
// across client disconnects until the server ends this test session.
@interface MEUTestHost : XCTestCase
@end

@implementation MEUTestHost
- (void)testServe {
    NSLog(@"MEU_XCTEST_READY pid=%d", NSProcessInfo.processInfo.processIdentifier);
    for (;;) {
        @autoreleasepool {
            [NSRunLoop.mainRunLoop runUntilDate:[NSDate dateWithTimeIntervalSinceNow:1]];
        }
    }
}
@end
