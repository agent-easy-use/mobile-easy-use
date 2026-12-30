export const cleanup = 'Remove the override as soon as you finish the operation that needs it, even if the operation fails.';

export const method = {
  summary: 'Skip the original Android or iOS method on matching calls and return the supplied value.',
  returnType: 'Match the original return type. For an iOS BOOL, use 0 or 1.',
  returnJs: 'Compute the replacement from the method arguments in declaration order.',
  filterJs: 'Receives the method arguments in declaration order (on iOS, excluding self and _cmd). Return true to replace the call or false to run the original method.',
};
export const field = {
  summary: 'Set an Android static field to a temporary value.',
  writes: 'Installation writes the field once. The app can change it afterward. Removal writes back the value saved at installation, overwriting any later change.',
  threading: 'Installation and removal have no thread guarantee. The caller must meet any thread requirements of the target.',
  instances: 'For an Android instance field or a writable iOS Objective-C property, use exec and call the SDK function override.field({ instance, field }, value) on Android or override.field({ instance, property }, value) on iOS.',
  valueJs: 'Compute the field value once at installation, with no arguments.',
};
export const source = {
  summary: 'Change locals at a source line. Android also supports early return.',
  location: 'Use a local source file matching the running build and a 1-based line number.',
  options: `On arm64 iOS, keep the matching Xcode build in DerivedData. For a custom build directory, set ios.debugger.derivedDataPath in .meu/config.json.
Numbers and booleans are supported. Unoptimized locals stored directly on the stack
(excluding parameters) also support these types:
  Swift        String and single optionals of String, integers, Float, Double and Bool
  Objective-C  NSString, NSNumber, NSArray and NSDictionary
Use null for nil. Compiled code may already be using a copy of the original value.

Objective-C object writes assume strong ARC ownership. Check the declaration first.
Writing to weak, unsafe, autoreleasing or non-ARC storage can crash the app.`,
  registration: 'The returned overrideId confirms registration. Exercise the app path that reaches this line and verify the expected effect.',
  valueJs: 'Return a mapping at installation. Each value can be a constant or a synchronous function of { get }.',
  earlyReturnJs: 'Compute the return value after local writes, using { get } to read locals.',
};
export const list = {
  summary: 'Show the overrides registered in this session to diagnose unexpected app behavior.',
  entries: 'Each entry includes overrideId and definition (the target). If removal failed, error contains the reason.',
};
export const remove = {
  summary: 'Remove an override using the ID saved at installation, in the same session.',
  id: 'Use the overrideId from an override installation or one returned by an exec script in the same session.',
};
