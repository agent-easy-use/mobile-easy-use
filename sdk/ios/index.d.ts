/// <reference types="frida-gum" />

import ObjCBridge from 'frida-objc-bridge';

export {};

/**
 * Canonical API contract for generating iOS probe scripts. Load the built ios.js in Bootstrap,
 * then use ObjC, drive, override, inspect, element, common, Test, and runtimeStatus as globals; do not import this file at runtime.
 * Load only this platform declaration; Android and iOS globals belong to separate runtimes.
 * Probe modules should export functions and perform actions when called, not at module load.
 * Await asynchronous SDK calls and check result.ok before relying on an action or wait.
 * Return values are serialized by the transport for Host/Agent; ordinary objects need no manual stringify.
 * MEU CLI exec loads a fresh ES Module per invocation, calls the default export (or the function named by #export) with --args as one JSON argument,
 * and Frida RPC serializes the awaited result before the server returns it through WebSocket.
 * Exec supports relative static imports and re-exports of .js and .mjs files. Imported modules are shared
 * within the session; inline code resolves imports from the caller’s working directory.
 * Prefer extracting JSON-compatible business values from native objects before returning them:
 * default serialization may provide only an object description, not business state.
 *
 * Public SDK APIs are callable from any thread; their implementations own required platform-thread
 * dispatch unless a method JSDoc states a caller-thread requirement.
 */
declare global {
  /** Public runtime namespaces. */
  const drive: Readonly<IOSDriveApi>;
  const override: Readonly<IOSOverrideRuntimeApi>;
  const inspect: Readonly<IOSInspectApi>;
  const element: Readonly<IOSElementApi>;
  const common: Readonly<IOSCommonApi>;

  /** Input operations require a connected Host and independent XCTest Driver with the target App in foreground.
   * Successful responses report action completion. Transport/setup errors may reject.
   * The 30000 ms operation budget includes App target resolution and Host/Runner requests;
   * the internal event deadline reserves 1000 ms for the response. Await a UI/business condition
   * when needed. Resolved coordinates are not tracked if the view moves before dispatch.
   * iOS 18/26: actions use native synthesized touch/text events. On SYNTHESIS_UNCERTAIN,
   * completion is unknown: do not retry automatically; restart the Runner and inspect the UI.
   */
  interface IOSDriveApi {
    /** Tap the visible center of a UIView after hit-testing it or its descendants. A raw screen point can hit any receiver.
     * @example
     * const tap = await drive.click('form.submit');
     * if (tap.ok) await drive.wait('receipt', 'visible');
     */
    click(target: IOSInputTarget): Promise<IOSClickResult>;
    /** Tap to focus, then synthesize a non-empty text input; existing contents are not cleared.
     * A text failure can follow a successful tap. Read the field to verify the resulting text.
     * @example const result = await drive.input('form.text', 'hello');
     */
    input(target: IOSInputTarget, text: string): Promise<IOSTargetInputResult>;
    /** Compute endpoints in the App and drag in the finger direction, clamped to visible target
     * bounds (App bounds for a raw coordinate). Completion does not wait for scrolling inertia.
     * The requested distance is 300 pt. The returned endpoints describe the clamped gesture.
     * @example const result = await drive.scroll('form.results', 'up');
     */
    scroll(target: IOSInputTarget, direction: IOSInputDirection): Promise<IOSScrollResult>;
    /** Resolve the target in the App and synthesize a real touch held for 600 ms.
     * @example const result = await drive.longPress({ x: 120, y: 360 });
     */
    longPress(target: IOSInputTarget): Promise<IOSLongPressResult>;

    /** Re-resolve the query on each poll, or check the same native instance when given a view.
     * A missing match satisfies none of the states, including hidden. Lookup errors are retried.
     * @example const ready = await drive.wait('form.submit', 'visible');
     */
    wait(
      target: string | IOSUiPath | ObjCBridge.Object,
      state: IOSUiWaitState,
      options?: IOSWaitOptions,
    ): Promise<IOSWaitResult>;

    /** Poll one boolean predicate at a time. Exceptions retry; a non-boolean result yields INVALID_ARGUMENT.
     * The polling budget is checked after a false result or an exception. A late true succeeds;
     * a pending predicate can keep the wait open even after the caller's request times out.
     * @example const gone = await drive.waitUntil(async () => !(await inspect.ui.isExisting('loading')));
     */
    waitUntil(predicate: () => boolean | Promise<boolean>, options?: IOSWaitOptions): Promise<IOSWaitResult>;
  }
  interface IOSElementApi {
    /** Resolve an identifier or path on main, starting at the key window (or first visible window).
     * Each step searches the preceding UIView and its descendants, including itself, without backtracking.
     * A bare string matches an accessibility identifier. Use a label:: path step for a label.
     * A valid query with no match returns null; an invalid target rejects. A matched UIView may be hidden.
     * Raw wrapper operations retain UIKit thread requirements. Virtual accessibility/SwiftUI nodes
     * without a UIView are not searchable.
     * @example const view = await element.findUiView(['identifier::form.container', 'label::Submit']);
     */
    findUiView(target: string | IOSUiPath): Promise<ObjCBridge.Object | null>;
  }
  interface IOSCommonApi {
    /** Only the synchronous part before the first await runs on main; returned promises are adopted.
     * Callback errors reject. Never block waiting for the returned Promise.
     */
    runOnMainThread<T>(work: () => T | Promise<T>): Promise<T>;
    /** Name of the calling thread; null if unnamed or unavailable. No thread dispatch. */
    currentThreadName(): string | null;
    /** Exact name first, then module-qualified suffix; null if absent, throws if ambiguous. Objective-C runtime classes only. */
    findClass(className: string, selectors?: readonly string[]): ObjCBridge.Object | null;
  }
  interface IOSMethodDefinition { className: string; selector: `- ${string}` | `+ ${string}`; filter?: (...args: NativeCallbackArgumentValue[]) => boolean }
  /** Keep the returned removal function in the session and await it during cleanup. */
  interface IOSOverrideRuntimeApi {
    /** Return a fixed value or compute it synchronously from the method arguments.
     * When supplied, the synchronous filter selects the replacement only on literal true;
     * callback/filter errors are reported and fall back to the original method.
     * Arguments and return use NativeCallback ABI values, not high-level ObjC conversion:
     * object arguments are pointers, BOOL is numeric, and structs/64-bit values use Frida ABI types.
     * Remove nested replacements in reverse order.
     */
    method(definition: IOSMethodDefinition, returnInstead: NativeCallbackReturnValue | ((...args: NativeCallbackArgumentValue[]) => NativeCallbackReturnValue)): Promise<() => Promise<void>>;
    /** Write a direct value through a writable instance property. Removal restores the value read at
     * installation, overwriting any intervening app write.
     * No main-thread dispatch: both installation and removal run accessors on the calling thread.
     * For UIKit or other main-thread properties, dispatch BOTH calls with common.runOnMainThread.
     * @example const remove = await common.runOnMainThread(() => override.field({ instance: label, property: 'text' }, title));
     * @example await common.runOnMainThread(remove);
     */
    field(definition: { instance: ObjCBridge.Object; property: string }, value: any): Promise<() => Promise<void>>;
    /** Supply local-variable changes, earlyReturn, or both. Values are native expressions.
     * Concurrent removals share one request. If removal rejects, call the same closure to retry.
     * earlyReturn is an LLDB expression. Swift early return is not supported reliably:
     * Swift Int(200) can report success but return an incorrect value to the native caller.
     * Use Swift local-variable overrides instead. Objective-C returns still require an ABI-compatible expression.
     */
    source(definition: IOSSourceDefinition, overrides: Record<string, string>, earlyReturn?: string): Promise<() => Promise<void>>;
    source(definition: IOSSourceDefinition, overrides: Record<string, string> | undefined, earlyReturn: string): Promise<() => Promise<void>>;
  }
  /** A failed capture may still contain partial data; do not infer absence from incomplete records.
   * Capacity limits or collection errors are reported through error, not thrown by this result type.
   */
  type IOSInspectResult<T> = { ok: true; data: T[]; error: null } | { ok: false; data: T[]; error: string };
  /** Keep the watcher in the session. Await stop() in finally and inspect its final result. */
  interface IOSWatcher<T> {
    /** Tracks removal. A watcher can remain registered after capture stops or cleanup fails. */
    readonly status: 'registered' | 'removed';
    /** Read a cumulative snapshot. Once stop begins, new reads return ok:false with empty data. */
    current(): Promise<IOSInspectResult<T>>;
    /** Remove observation and return final cumulative records; repeated calls are supported.
     * Read data even when ok is false. If removal failed and status is registered, retry stop.
     * Caller-owned native references retain their own lifetime.
     * Method observation does not wait for running business calls to finish.
     */
    stop(): Promise<IOSInspectResult<T>>;
  }
  type IOSLogMethodWatcher<T> = IOSWatcher<T>;
  interface IOSLogRecord { timestamp: string; threadId: number; threadName: string | null; tag: string; level: string | null; message: string }
  interface IOSMethodEnter { receiver: ObjCBridge.Object; args: NativeCallbackArgumentValue[] }
  interface IOSMethodLeave extends IOSMethodEnter { result: NativeCallbackReturnValue; exception: undefined }
  /** Callbacks run synchronously on the intercepted thread. Returned records are not serialized
   * or deep-copied. A JS reference alone does not extend a borrowed native object's lifetime.
   * Prefer copying business values in the callback. To use an ObjC object later, explicitly
   * retain it before returning the record and release it when finished; stop() does not release it.
   * Arguments/results use raw NativeCallback ABI values; convert object pointers with ObjC.Object.
   */
  interface IOSMethodOptions {
    /** Fields to store at entry. Return a plain record synchronously. */
    enter?: (context: IOSMethodEnter) => Record<string, any>;
    /** Fields to add at exit. A callback error is reported with partial data. */
    leave?: (context: IOSMethodLeave) => Record<string, any>;
    /** Non-negative safe integer frame limit; omitted or zero disables stack capture. */
    stack?: number;
  }
  interface IOSMethodFrame { address: string; moduleName: string | null; name: string | null; fileName: string | null; lineNumber: number | null }
  /** callId identifies a call within this watch. timestamp is recorded at entry.
   * durationMs is null while running or if timing was unavailable. */
  interface IOSMethodRecord {
    callId: number; timestamp: string; threadId: number; threadName: string | null;
    status: "running" | "returned"; durationMs: number | null;
    enter?: Record<string, any>; leave?: Record<string, any>; stack?: IOSMethodFrame[];
  }
  /** Host source file and positive line number, or a hexadecimal address (0x...).
   * An optional condition is a native expression evaluated at the breakpoint. */
  type IOSSourceDefinition = ({ kind?: 'source'; file: string; line: number } | { kind: 'address'; address: string }) & { condition?: string };
  /** Map output field names to nonempty native debugger expressions. */
  type IOSSourceCapture = Record<string, string>;
  interface IOSSourceFrame { function: string | null; module: string | null; sourceFile: string | null; line: number | null }
  interface IOSSourceOptions {
    capture?: IOSSourceCapture;
    /** Integer frame limit in [0, 256]; omitted or zero disables stack capture. */
    stack?: number;
  }
  interface IOSSourceRecord {
    hitId: string; timestamp: string; threadId: number; threadName: string | null;
    capture?: Record<string, IOSJsonValue>; stack?: IOSSourceFrame[];
  }
  interface IOSInspectApi {
    ui: IOSInspectUiApi;
    log: {
      /** Independent exact TAG subscriptions for NSLog/NSLogv (including Swift NSLog); no regex.
       * Matches a literal "[TAG] " format prefix or a leading "[%@]" TAG argument.
       * Supply a nonempty array of nonempty strings without NUL.
       * Collection stops accepting records at 10000 records or 2 * 1024 * 1024 UTF-16 text units;
       * current/stop report the capacity error with partial data. Still call stop to remove the subscription.
       */
      watch(tags: string[]): Promise<IOSLogMethodWatcher<IOSLogRecord>>;
    };
    method: {
      /** Fixed signatures only; arguments/results use NativeCallback ABI. Variadic methods and native exception unwinding are unsupported.
       * At most 10000 calls; excess calls report a capture error. Remove overlapping method watches/overrides in reverse order.
       * When supplied, filter receives the method arguments and must return true to record a call.
       */
      watch(definition: IOSMethodDefinition, options?: IOSMethodOptions): Promise<IOSLogMethodWatcher<IOSMethodRecord>>;
    };
    source: {
      /** Evaluate captures at matching hits. current reads Host records as JSON snapshots.
       * If the Host request fails, data contains the last cached snapshot. */
      watch(definition: IOSSourceDefinition, options?: IOSSourceOptions): Promise<IOSWatcher<IOSSourceRecord>>;
    };
  }

  /** Native UI reads run on the main thread. For a valid query with no match, all five state
   * checks return false; tree, layout and targeted screenshots reject. Invalid queries can reject.
   */
  interface IOSInspectUiApi {
    /** True when the query resolves. A supplied UIView still exists when detached. */
    isExisting(target: IOSInspectUiTarget): Promise<boolean>;
    /** Requires a window, visible ancestors, effective alpha > 0.01 and a nonempty area after window, screen and ancestor clipping. Overlap by other views is ignored. */
    isVisible(target: IOSInspectUiTarget): Promise<boolean>;
    /** True when the target exists and fails the visibility check. */
    isHidden(target: IOSInspectUiTarget): Promise<boolean>;
    /** Reads UIView.isFirstResponder(). */
    isFocused(target: IOSInspectUiTarget): Promise<boolean>;
    /** Requires userInteractionEnabled on the view and, for a UIControl, its enabled flag. */
    isEnabled(target: IOSInspectUiTarget): Promise<boolean>;
    /** Root is depth 0; default 3; integer 0..64. Empty children may mean depth limit.
     * Requires an attached window to convert bounds to px.
     * Node targets are borrowed UIView references owned by their UI hierarchy. Retain/release explicitly on main if needed beyond that lifetime.
     * Node targets are usable inside the app. Return plain fields such as className and bounds to the host.
     * @example const { className, bounds } = await inspect.ui.tree('form.container', 0);
     */
    tree(target: IOSInspectUiTarget, depth?: number): Promise<IOSUITreeNode>;
    /** Local bounds in px. Uses UIView.bounds (origin may be nonzero) and the attached window's screen scale. */
    layout(target: IOSInspectUiTarget): Promise<IOSUILocalLayout>;
    /** Parent bounds and the target's axis-aligned box in parent pixels. Requires a superview and an attached window. */
    layoutInParent(target: IOSInspectUiTarget): Promise<IOSUIRelativeLayout>;
    /** Owning window bounds and target box in window pixels. Requires an attached window. */
    layoutInWindow(target: IOSInspectUiTarget): Promise<IOSUIRelativeLayout>;
    /** Display bounds and the target's unclipped box in screen pixels. Divide a point in targetBounds by the returned scale for drive input in screen points. */
    layoutInScreen(target: IOSInspectUiTarget): Promise<IOSUIRelativeLayout>;
    /** Render the key app window (or first visible window) and save the image on the host. */
    screenshotWindow(): Promise<IOSUIScreenshot>;
    /** Crop the target from its rendered window. Rejects if the target yields no image. */
    screenshotElement(target: IOSInspectUiTarget): Promise<IOSUIScreenshot>;
    /** Capture the target's owning window. By default the host draws a dashed 2 pt border
     * inside the target rectangle; an empty intersection rejects. Pass false for the original
     * window image with highlight set to null. Both modes require a target with a window.
     */
    screenshotElementInWindow(target: IOSInspectUiTarget, highlight?: boolean): Promise<IOSUIScreenshot>;
  }
  type IOSInspectUiTarget = string | IOSUiPath | ObjCBridge.Object;
  interface IOSUITreeNode {
    className: string;
    target: ObjCBridge.Object;
    /** Local bounds in px, captured during traversal. */
    bounds: IOSUIRect;
    children: IOSUITreeNode[];
  }
  interface IOSUIRect { x: number; y: number; width: number; height: number }
  interface IOSUILocalLayout {
    bounds: IOSUIRect;
    unit: 'px';
    /** Owning UIScreen.scale, not nativeScale; pt = px / scale. */
    scale: number;
  }
  interface IOSUIRelativeLayout extends IOSUILocalLayout { targetBounds: IOSUIRect }
  interface IOSUIScreenshot {
    /** Absolute path to the saved image on the host filesystem. */
    filePath: string;
    width: number;
    height: number;
    format: 'png' | 'jpeg';
    unit: 'px';
    /** Captured region in screen pixels. */
    region: IOSUIRect;
    /** Captured rectangle in window pixels. */
    sourceBounds: IOSUIRect;
    /** Border rectangle in output image pixels, or null when no border was drawn. */
    highlight: IOSUIRect | null;
    capturedAt: string;
    captureMethod: 'draw-view-hierarchy';
  }

  // The ObjC global namespace is supplied by the frida-gum reference above.
  // The SDK binds it to frida-objc-bridge; UIKit calls retain their own thread requirements.

  interface IOSRuntimeStatus {
    platform: 'ios';
    /** Objective-C availability only; does not guarantee native bridge or XCTest Driver readiness. */
    available: boolean;
    appId: string | null;
    /** Native MobileEasyUse version, or null when its symbol/runtime is unavailable. */
    releaseVersion: string | null;
  }

  /** Read target-process runtime metadata synchronously; does not query the independent XCTest Driver.
   * @example const status = runtimeStatus();
   */
  function runtimeStatus(): IOSRuntimeStatus;

  type IOSJsonPrimitive = string | number | boolean | null;
  type IOSJsonValue =
    | IOSJsonPrimitive
    | readonly IOSJsonValue[]
    | { readonly [key: string]: IOSJsonValue };

  /** Non-empty values, matched case-sensitively. identifier/label match exactly.
   * class:: matches a full runtime class name, including subclasses.
   * No JS getters or text:: steps.
   */
  type IOSUiPathStep =
    | `identifier::${string}`
    | `label::${string}`
    | `class::${string}`;

  /** Non-empty path. element.findUiView, drive and inspect.ui share native UIView query semantics.
   * Each step selects the first match in the preceding subtree, including its root; no backtracking.
   */
  type IOSUiPath = readonly [IOSUiPathStep, ...IOSUiPathStep[]];

  type IOSUiState = 'exists' | 'visible' | 'hidden' | 'focused' | 'enabled';

  /** Direction of finger movement; content normally moves in the opposite direction. */
  type IOSInputDirection = 'up' | 'down' | 'left' | 'right';
  /** Screen points for the XCTest Runner. To convert from layoutInScreen, divide screen pixels by its scale. */
  interface IOSScreenLocation {
    /** Absolute main-screen coordinate in the current interface orientation, in points (not pixels).
     * Must be finite and inside the foreground UIWindowScene's key window visible bounds.
     */
    x: number;
    /** Same coordinate space and bounds requirements as x. */
    y: number;
  }

  /** Identifier/path targets use the native element query in the target App, using first-match UIView
   * semantics (no ambiguity error). Lookup, clipping and hit-testing run in one App main-queue turn.
   * A missing UIView fails; a hidden, detached or non-interactive target also fails.
   * The actual touch-down point must hit the target or a descendant through the App's
   * front-to-back window order in the target scene, including equal-level windows.
   * Pass-through windows are skipped. This precheck excludes other processes' system windows
   * and does not track changes after resolution. Raw coordinates do not require a target hit.
   * Only the clipped visible screen center/bounds and gesture endpoints reach the Runner;
   * no XCTest element query is used. Requires a foreground UIWindowScene on the main screen.
   * Virtual accessibility elements without a UIView are not addressable by identifier/path;
   * use known coordinates.
   * Only UIView instances are accepted from ObjCBridge.Object; arbitrary ObjC objects are invalid.
   */
  type IOSInputTarget = string | IOSUiPath | ObjCBridge.Object | IOSScreenLocation;
  type IOSInputAction = 'click' | 'input' | 'scroll' | 'longPress';

  interface IOSClickSuccess {
    ok: true;
    action: 'click';
    mode: 'semantic';
  }

  interface IOSTargetInputSuccess {
    ok: true;
    action: 'input';
    mode: 'semantic';
    /** JavaScript string length (UTF-16 code units). */
    textLength: number;
  }

  interface IOSScrollSuccess {
    ok: true;
    action: 'scroll';
    mode: 'semantic';
    /** Actual clamped gesture endpoints in screen points. */
    startX: number;
    startY: number;
    endX: number;
    endY: number;
    /** Requested distance in points; actual travel may be shorter after clamping. */
    distance: number;
    direction: IOSInputDirection;
  }

  interface IOSLongPressSuccess {
    ok: true;
    action: 'longPress';
    mode: 'semantic';
  }

  type IOSInputSuccess = IOSClickSuccess | IOSTargetInputSuccess | IOSScrollSuccess | IOSLongPressSuccess;

  interface IOSInputFailure<TAction extends IOSInputAction = IOSInputAction> {
    ok: false;
    action: TAction;
    mode: 'semantic';
    error: {
      /** Open set from SDK/Host/Driver, e.g. INVALID_ARGUMENT, INVALID_TARGET, INVALID_COORDINATES,
       * ELEMENT_NOT_FOUND, TOUCH_TARGET_MISMATCH, NO_TOUCH_RECEIVER, VIEW_NOT_VISIBLE,
       * TARGET_NOT_FOREGROUND, BACKEND_UNAVAILABLE, UNSUPPORTED_SYNTHESIS, INPUT_TIMEOUT,
       * SYNTHESIS_FAILED, SYNTHESIS_UNCERTAIN, or DRIVER_ERROR.
       */
      code: string;
      /** Touch-target errors identify the requested UIView and screen point; mismatches also
       * identify the hit UIView and whether it belongs to another App window.
       */
      message: string;
    };
  }

  type IOSClickResult = IOSClickSuccess | IOSInputFailure<'click'>;
  type IOSTargetInputResult = IOSTargetInputSuccess | IOSInputFailure<'input'>;
  type IOSScrollResult = IOSScrollSuccess | IOSInputFailure<'scroll'>;
  type IOSLongPressResult = IOSLongPressSuccess | IOSInputFailure<'longPress'>;
  type IOSInputResult = IOSInputSuccess | IOSInputFailure;

  interface IOSWaitOptions {
    /** Polling budget in milliseconds. Must be positive and finite; defaults to 5000. */
    timeoutMs?: number;
    /** Positive finite delay between checks in milliseconds, default 100. First check is immediate. */
    intervalMs?: number;
  }

  type IOSUiWaitState = IOSUiState;
  type IOSWaitErrorCode = 'TIMEOUT' | 'INVALID_ARGUMENT';

  interface IOSWaitSuccess {
    ok: true;
  }

  interface IOSWaitFailure {
    ok: false;
    error: {
      code: IOSWaitErrorCode;
      message: string;
      /** Most recent check error, when available on TIMEOUT. */
      lastCheckError?: string;
    };
  }

  type IOSWaitResult = IOSWaitSuccess | IOSWaitFailure;

  const Test: Readonly<IOSTestApi>;

  type IOSTestCallback = () => unknown;
  type IOSTestJsonValue = null | boolean | number | string
    | readonly IOSTestJsonValue[] | { readonly [key: string]: IOSTestJsonValue };

  /** Choose assertions by verification target:
   * - UI controls and properties: read with inspect.ui or native access on main, then assert the returned value.
   * - Visual appearance: use screenshot matchers.
   * - Native business objects and state: read primitive values or plain JSON snapshots,
   *   then use general-purpose matchers.
   *
   * Mismatches throw or reject with AssertionError.
   * Each matcher checks once. Await screenshot comparisons.
   */
  interface IOSTestMatchers {
    /** Each .not flips the expected comparison result. Input and capture errors still propagate. */
    readonly not: this;
    /** Compare using Object.is; native wrappers use JavaScript reference identity. */
    toBe(expected: unknown): void;
    /** Structural comparison for acyclic plain JSON objects, arrays and primitive values.
     * Object key order is ignored; array order matters. Only own enumerable string keys are compared.
     * Native objects, Date, Map, Set and cyclic graphs are unsupported; inputs are not validated.
     */
    toEqual(expected: IOSTestJsonValue): void;
    /** Numeric comparisons require finite numbers on both sides; no coercion. */
    toBeGreaterThan(expected: number): void;
    toBeGreaterThanOrEqual(expected: number): void;
    toBeLessThan(expected: number): void;
    toBeLessThanOrEqual(expected: number): void;
    /** Match a string with a fresh copy of the RegExp starting at index zero. The supplied lastIndex is preserved. */
    toMatch(expected: RegExp): void;
    /** For two strings, check for a substring. For an array, use includes; object elements compare by reference. */
    toContain(expected: unknown): void;
  }

  interface IOSTestElementMatchers extends IOSTestMatchers {
    /** Capture the current element through inspect.ui.screenshotElement, then compare on Host.
     * Use expect(target); baselinePath points to an existing Host PNG/JPEG.
     * CLI exec resolves relative paths against the CLI working directory, for both files and inline code.
     * MCP exec resolves them against the MCP process working directory.
     * Handles platform thread dispatch internally. No baseline updates or diff images.
     * Color threshold is 0.2; anti-alias differences are ignored. Size mismatch fails.
     * On mismatch, AssertionError actual/expected contain the captured/baseline Host paths.
     * Capture, missing-image, file/decoding/transport errors propagate, including under .not.
     * @example await Test.create().expect('button').toMatchElementScreenshot('/absolute/baseline.png');
     */
    toMatchElementScreenshot(baselinePath: string, options?: {
      /** Allowed differing pixel ratio in [0, 1], inclusive. Defaults to 0. */
      maxDiffPixelRatio?: number;
    }): Promise<void>;
  }

  interface IOSTestWindowMatchers extends IOSTestMatchers {
    /** Capture the current window through inspect.ui.screenshotWindow, then compare on Host.
     * Use expect(); baselinePath points to an existing Host PNG/JPEG.
     * Uses the same path resolution, pixel thresholds and error handling as toMatchElementScreenshot.
     * A size mismatch fails the comparison. A missing baseline or failed capture rejects even under .not.
     * @example await Test.create().expect().toMatchWindowScreenshot('/absolute/baseline.png');
     */
    toMatchWindowScreenshot(baselinePath: string, options?: {
      /** Allowed differing pixel ratio in [0, 1], inclusive. Defaults to 0. */
      maxDiffPixelRatio?: number;
    }): Promise<void>;
  }

  interface IOSTestExpect {
    /** Create matchers for an actual value or UI target; message prefixes assertion failures. */
    (actual?: undefined, message?: string): IOSTestWindowMatchers;
    (actual: IOSInspectUiTarget, message?: string): IOSTestElementMatchers;
    (actual: unknown, message?: string): IOSTestMatchers;
  }

  type IOSTestSelection = { describe?: undefined; test?: undefined }
    | { describe: string; test?: string };

  interface IOSTestReference {
    describe: string;
    test: string;
  }

  interface IOSTestFailure {
    phase: 'beforeEach' | 'test' | 'afterEach';
    name: string;
    message: string;
    stack: string;
    matcher?: string;
    /** Display strings, not native object references. */
    actual?: string;
    expected?: string;
  }

  interface IOSTestResult extends IOSTestReference {
    status: 'passed' | 'failed' | 'notRun';
    durationMs: number;
    errors: IOSTestFailure[];
  }

  interface IOSTestReport {
    ok: boolean;
    total: number;
    passed: number;
    failed: number;
    notRun: number;
    tests: IOSTestResult[];
  }

  interface IOSTestCollection {
    /** Register a non-nested group with a unique name; callback must be synchronous registration only.
     * An async callback or a returned thenable causes a synchronous TypeError.
     * Failed registration discards the group.
     */
    describe<T>(name: string, register: () => T extends PromiseLike<unknown> ? never : T): void;
    /** Register inside describe with a unique name; return or await all asynchronous work.
     * Returning false still passes. A thrown error or rejected promise fails the test.
     */
    test(name: string, callback: IOSTestCallback): void;
    /** Await setup hooks in declaration order. A failure skips the remaining setup and the test body. */
    beforeEach(callback: IOSTestCallback): void;
    /** All cleanup hooks are attempted in declaration order, even after setup/body failure.
     * Cleanup must tolerate partial setup. The test records each failure and its phase in errors[].
     */
    afterEach(callback: IOSTestCallback): void;
    readonly expect: IOSTestExpect;
    /** List registered test names in declaration order. */
    list(): IOSTestReference[];
    /** Run all with no selection or {}; otherwise select a describe or a describe+test pair.
     * Invalid selections or no matching tests reject. Runs serially; after failure, remaining tests are notRun.
     * While running, registration and concurrent/nested runs across collections are rejected.
     * Test failures resolve with a report; check report.ok. Collections can run again after completion.
     */
    run(selection?: IOSTestSelection): Promise<IOSTestReport>;
  }

  interface IOSTestApi {
    /** Create a collection with its own groups. Collections share one active run per SDK runtime.
     * @example
     * const { describe, test, expect, run } = Test.create();
     * describe('app', () => {
     *   test('runtime available', () => expect(runtimeStatus().available).toBe(true));
     * });
     * const report = await run();
     */
    create(): IOSTestCollection;
  }
}
