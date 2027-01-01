/// <reference types="frida-gum" />

import ObjCBridge from 'frida-objc-bridge';

export {};

/**
 * Canonical API contract for generating iOS probe scripts. Load the built ios.js in Bootstrap,
 * then use ObjC, drive, override, inspect, element, common, Test, and runtimeStatus as globals; do not import this file at runtime.
 * Load only this platform declaration; Android and iOS globals belong to separate runtimes.
 * Probe modules should export functions and perform actions when called, not at module load.
 * Await each drive operation. Success resolves to undefined. Failures reject with an Error.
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

  /** Input operations require a foreground App hosting XCTest.
   * Actions resolve on completion. Input failures reject with an Error carrying code.
   * The 30000 ms operation budget includes queueing, target resolution and native synthesis;
   * the internal event deadline reserves 1000 ms for the response. Await a UI/business condition
   * when needed. Resolved coordinates are not tracked if the view moves before dispatch.
   * iOS 18/26: actions use native synthesized touch/text events. On SYNTHESIS_UNCERTAIN,
   * completion is unknown: do not retry automatically; reconnect the session and inspect the UI.
   */
  interface IOSDriveApi {
    /** Tap the visible center of a UIView after hit-testing it or its descendants. A raw screen point can hit any receiver.
     * @example
     * await drive.click('form.submit');
     * await drive.wait('receipt', 'visible');
     */
    click(target: IOSScreenTarget): Promise<void>;
    /** Tap the field, clear existing text, then type. Pass an empty string to clear.
     * Replacing nonempty text requires a UITextInput editor that supports selection.
     * A text failure can follow a successful tap. Read the field to verify the resulting text.
     * @example await drive.input('form.text', 'hello');
     */
    input(target: IOSScreenTarget, text: string): Promise<void>;
    /** Compute endpoints in the App and drag in the finger direction, clamped to visible target
     * bounds (App bounds for a raw coordinate). Completion does not wait for scrolling inertia.
     * The requested distance is 300 pt.
     * @example await drive.scroll('form.results', 'up');
     */
    scroll(target: IOSScreenTarget, direction: IOSInputDirection): Promise<void>;
    /** Resolve the target in the App and synthesize a real touch held for 600 ms.
     * @example await drive.longPress({ x: 120, y: 360 });
     */
    longPress(target: IOSScreenTarget): Promise<void>;

    /** Re-resolve the query on each poll, or check the same native instance when given a view.
     * A missing match satisfies none of the states, including hidden. Lookup errors are retried.
     * @example await drive.wait('form.submit', 'visible');
     */
    wait(
      target: IOSViewTarget,
      state: IOSUiWaitState,
      options?: IOSWaitOptions,
    ): Promise<void>;

    /** Poll one boolean predicate at a time. Exceptions retry; a non-boolean result yields INVALID_ARGUMENT.
     * The polling budget is checked after a false result or an exception. A late true succeeds;
     * a pending predicate can keep the wait open even after the caller's request times out.
     * @example await drive.waitUntil(async () => !(await inspect.ui.isExisting('loading')));
     */
    waitUntil(predicate: () => boolean | Promise<boolean>, options?: IOSWaitOptions): Promise<void>;
  }
  interface IOSElementApi {
    /** Resolve an identifier or path on main, starting at the key window (or first visible window).
     * Each step searches the preceding UIView and its descendants, including itself, without backtracking.
     * A standalone "meuId::12" from inspect.ui.tree looks up the UIView directly, regardless of window focus.
     * Other bare strings match accessibility identifiers. Use a label:: path step for a label.
     * A valid query with no match returns null; an invalid target rejects. A matched UIView may be hidden.
     * Raw wrapper operations retain UIKit thread requirements. Virtual accessibility/SwiftUI nodes
     * without a UIView are not searchable.
     * @example const view = await element.findUiView(['identifier::form.container', 'label::Submit']);
     */
    findUiView(target: IOSViewLocator): Promise<ObjCBridge.Object | null>;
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
  /** Save the returned ID and await override.remove(id) when finished. */
  interface IOSOverrideRuntimeApi {
    remove(overrideId: string): Promise<void>;
    list(): { overrideId: string; definition: object; error?: string }[];
    /** Return a fixed value or compute it synchronously from the method arguments.
     * When supplied, the synchronous filter selects the replacement only on literal true;
     * callback/filter errors are reported and fall back to the original method.
     * Arguments and return use NativeCallback ABI values, not high-level ObjC conversion:
     * object arguments are pointers, BOOL is numeric, and structs/64-bit values use Frida ABI types.
     * Remove nested replacements in reverse order.
     */
    method(definition: IOSMethodDefinition, returnInstead: NativeCallbackReturnValue | ((...args: NativeCallbackArgumentValue[]) => NativeCallbackReturnValue)): Promise<string>;
    /** Write a direct value through a writable instance property. Removal restores the value read at
     * installation, overwriting any intervening app write.
     * Installation and removal have no thread guarantee. The caller must meet any thread requirements of the getter and setter.
     */
    field(definition: { instance: ObjCBridge.Object; property: string }, value: any): Promise<string>;
    /** Only local variables can be changed. Parameters are read-only.
     * Write numbers and booleans, plus unoptimized direct stack locals:
     * Swift String and single Optionals of String, numbers and Bool, or Objective-C
     * NSString, NSNumber, NSArray and NSDictionary.
     * Objective-C assumes strong ARC storage. Other ownership may crash the app.
     * Use null for nil. Compiled code may already be using a copy.
     */
    source(definition: IOSOverrideSourceDefinition, overrides: Record<string, IOSJsonValue | ((context: IOSSourceContext) => IOSJsonValue)>): Promise<string>;
  }
  /** A failed capture may still contain partial data; do not infer absence from incomplete records.
   * Capacity limits or collection errors are reported through error, not thrown by this result type.
   */
  interface IOSSnapshot<T> { data: T[]; error?: string }
  type IOSLogSnapshot = IOSSnapshot<IOSLogRecord>;
  type IOSMethodSnapshot = IOSSnapshot<IOSMethodRecord>;
  /** Include capture metadata when taking a screenshot. */
  interface IOSScreenshotOptions { detailed?: boolean }
  interface IOSRecordDetails { timestamp: string; threadId: number; threadName: string | null }
  type IOSWatchId<T> = string & { readonly __snapshot: T };
  interface IOSLogRecord extends IOSRecordDetails { tag: string; level: string | null; message: string }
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
  /** The timestamp marks method entry.
   * durationMs is null while running or if timing was unavailable. */
  interface IOSMethodRecord extends IOSRecordDetails {
    status: "running" | "returned"; durationMs: number | null;
    enter?: Record<string, any>; leave?: Record<string, any>; stack?: IOSMethodFrame[];
  }
  type IOSSourceLocation = { kind?: 'source'; file: string; line: number } | { kind: 'address'; address: string };
  type IOSOverrideSourceDefinition = { kind?: 'source'; file: string; line: number; condition?: (context: IOSSourceContext) => boolean };
  /** get reads a visible, recoverable variable during the synchronous hit callback. */
  interface IOSSourceContext { get(name: string): any }
  type IOSSourceDefinition = IOSSourceLocation & { condition?: (context: IOSSourceContext) => boolean };
  type IOSSourceCapture = Record<string, string | ((context: IOSSourceContext) => any)>;
  interface IOSSourceFrame { function: string | null; module: string | null; fileName: string | null; lineNumber: number | null }
  interface IOSSourceOptions {
    capture?: IOSSourceCapture;
    /** Integer frame limit in [0, 256]; omitted or zero disables stack capture. */
    stack?: number;
  }
  interface IOSSourceRecord extends IOSRecordDetails {
    capture?: Record<string, any>; stack?: IOSSourceFrame[];
  }
  type IOSSourceSnapshot = IOSSnapshot<IOSSourceRecord> & { location?: { status: 'bound'; method?: string } };
  interface IOSInspectApi {
    /** Read cumulative records. Each record includes a timestamp and thread information. */
    current<T>(id: IOSWatchId<T>): Promise<T>;
    current(id: string): Promise<IOSSnapshot<unknown>>;
    /** Release the watch and return its final snapshot, including partial results on capture errors. */
    stop<T>(id: IOSWatchId<T>): Promise<T>;
    stop(id: string): Promise<IOSSnapshot<unknown>>;
    ui: IOSInspectUiApi;
    log: {
      /** Independent exact TAG subscriptions for NSLog/NSLogv (including Swift NSLog); no regex.
       * Matches a literal "[TAG] " format prefix or a leading "[%@]" TAG argument.
       * Supply a nonempty array of nonempty strings without NUL.
       * Collection stops accepting records at 10000 records or 2 * 1024 * 1024 UTF-16 text units;
       * current/stop report the capacity error with partial data. Still call stop to remove the subscription.
       */
      watch(tags: string[]): Promise<IOSWatchId<IOSLogSnapshot>>;
    };
    method: {
      /** Fixed signatures only; arguments/results use NativeCallback ABI. Variadic methods and native exception unwinding are unsupported.
       * At most 10000 calls; excess calls report a capture error. Remove overlapping method watches/overrides in reverse order.
       * When supplied, filter receives the method arguments and must return true to record a call.
       */
      watch(definition: IOSMethodDefinition, options?: IOSMethodOptions): Promise<IOSWatchId<IOSMethodSnapshot>>;
    };
    source: {
      /** Observe a source line using matching Xcode build artifacts or a dSYM. Address-only watches have no local names. */
      watch(definition: IOSSourceDefinition, options?: IOSSourceOptions): Promise<IOSWatchId<IOSSourceSnapshot>>;
    };
  }

  /** Native UI reads run on the main thread. For a valid query with no match, all five state
   * checks return false. Tree, layout and targeted screenshots reject with ELEMENT_NOT_FOUND.
   * Invalid queries can reject.
   */
  interface IOSInspectUiApi {
    /** True when the query resolves. A supplied UIView still exists when detached. */
    isExisting(target: IOSViewTarget): Promise<boolean>;
    /** Requires a window, visible ancestors, effective alpha > 0.01 and a nonempty area after window, screen and ancestor clipping. Overlap by other views is ignored. */
    isVisible(target: IOSViewTarget): Promise<boolean>;
    /** True when the target exists and fails the visibility check. */
    isHidden(target: IOSViewTarget): Promise<boolean>;
    /** Reads UIView.isFirstResponder(). */
    isFocused(target: IOSViewTarget): Promise<boolean>;
    /** Requires userInteractionEnabled on the view and, for a UIControl, its enabled flag. */
    isEnabled(target: IOSViewTarget): Promise<boolean>;
    /** Root is depth 0; default 3; integer 0..64. Empty children may mean depth limit.
     * Specify space to include each node's position and size in pixels.
     * Use local for each node's own bounds, target for the query root's coordinates,
     * or parent for each node's immediate parent (local for a parentless root).
     * All bounds require an attached window to convert points to px.
     * Node targets are borrowed UIView references owned by their UI hierarchy. Retain/release explicitly on main if needed beyond that lifetime.
     * Each node includes a temporary meuId. Pass `meuId::${node.meuId}` as the target
     * to element.findUiView, drive or inspect.ui to select that exact UIView instance.
     * Node targets are usable inside the app. Return plain fields such as className and bounds to the host.
     * @example const { className, bounds } = await inspect.ui.tree('form.container', 0, 'local');
     */
    tree(target: IOSViewTarget, depth?: number, space?: 'local' | 'parent' | 'target' | 'window' | 'screen'): Promise<IOSUITreeNode>;
    /** Inspect one view on the UI thread. Returns actual size and native insets in px,
     * plus intrinsic dimensions that differ from the actual size.
     * Missing targets throw ELEMENT_NOT_FOUND. Requires an attached window for pixel conversion.
     * For positions relative to a container, use tree(container, 2, 'target').
     * @example const { width, height } = await inspect.ui.layout('form.container');
     */
    layout(target: IOSViewTarget): Promise<IOSUILayout>;
    /** Inspect geometric visibility, alpha, background, transform, text and image on the UI thread.
     * Missing targets throw ELEMENT_NOT_FOUND. Other views covering the target are ignored.
     * @example const style = await inspect.ui.style('meuId::12');
     */
    style(target: IOSViewTarget): Promise<IOSUIStyle>;
    /** Render the key app window (or first visible window) and save the image on the host. */
    screenshotWindow(options: { detailed: true }): Promise<IOSDetailedUIScreenshot>;
    screenshotWindow(options?: IOSScreenshotOptions): Promise<IOSUIScreenshot>;
    /** Crop the target from its rendered window. Rejects if the target yields no image. */
    screenshotElement(target: IOSViewTarget, options: { detailed: true }): Promise<IOSDetailedUIScreenshot>;
    screenshotElement(target: IOSViewTarget, options?: IOSScreenshotOptions): Promise<IOSUIScreenshot>;
    /** Capture the target's owning window. By default the host draws a dashed 2 pt border
     * inside the target rectangle; an empty intersection rejects. Pass false for the original
     * window image. Detailed results then have a null highlight. Both modes require a target with a window.
     */
    screenshotElementInWindow(target: IOSViewTarget, highlight: boolean | undefined, options: { detailed: true }): Promise<IOSDetailedUIScreenshot>;
    screenshotElementInWindow(target: IOSViewTarget, highlight?: boolean, options?: IOSScreenshotOptions): Promise<IOSUIScreenshot>;
  }
  /** Locate a UIView by accessibility identifier, UI path or temporary meuId.
   * Pass a node's meuId from inspect.ui.tree as a standalone string (e.g. "meuId::12").
   * It expires when the UIView is released, the session ends or the app exits.
   * Use a stable accessibility identifier or path for reusable scripts.
   */
  type IOSViewLocator = string | IOSUiPath;
  type IOSViewTarget = IOSViewLocator | ObjCBridge.Object;
  interface IOSUITreeNode {
    /** Temporary UIView identifier for meuId::12. Expires when the session ends or the app exits. */
    meuId: number;
    className: string;
    target: ObjCBridge.Object;
    /** Position and size in pixels in the specified coordinate space. */
    bounds?: IOSUIRect;
    /** Present for non-empty `accessibilityIdentifier`. */
    identifier?: string;
    /** Present for non-empty `accessibilityLabel`. */
    accessibilityLabel?: string;
    /** Present for non-empty text on `UILabel`, `UIButton.currentTitle`, and non-secure `UITextField` / `UITextView`. */
    text?: string;
    children: IOSUITreeNode[];
  }
  interface IOSUIRect { x: number; y: number; width: number; height: number }
  interface IOSUIInsets { left: number; top: number; right: number; bottom: number }
  interface IOSUILayout {
    className: string;
    unit: 'px';
    width: number;
    height: number;
    /** Owning UIScreen.scale. Divide tree screen coordinates by scale for drive input in points. */
    scale: number;
    layoutMargins: IOSUIInsets;
    /** All four edges in px when at least one inset is nonzero. */
    safeAreaInsets?: IOSUIInsets;
    /** Only defined intrinsic dimensions that differ from the actual size, in px. */
    intrinsicContentSize?: { width?: number; height?: number };
  }
  interface IOSUIStyle {
    /** UILabel, titled UIButton and non-secure UITextField or UITextView. */
    text?: {
      content: string;
      /** Base font size in px, before any automatic shrinking. */
      fontSize?: number;
      /** Base color in #AARRGGBB, null if not representable. */
      color?: string | null;
    };
    /** UIImageView with an image. Dimensions in px when a current CGImage is available. */
    image?: {
      bitmapWidth?: number;
      bitmapHeight?: number;
      contentMode: 'scaleToFill' | 'scaleAspectFit' | 'scaleAspectFill' | 'redraw' | 'center'
        | 'top' | 'bottom' | 'left' | 'right' | 'topLeft' | 'topRight' | 'bottomLeft' | 'bottomRight';
    };
    className: string;
    unit: 'px';
    scale: number;
    /** Non-identity UIView affine transform. Translation tx and ty are in px. */
    transform?: { a: number; b: number; c: number; d: number; tx: number; ty: number };
    /** Both full and partial satisfy isVisible. */
    visible: 'full' | 'partial' | 'none';
    /** One observed cause for partial or none. transparent means combined opacity ≤ 0.01. */
    visibilityReason?: 'detached' | 'hidden' | 'ancestorHidden' | 'windowHidden' | 'transparent'
      | 'zeroSize' | 'ancestorClipping' | 'outsideWindow' | 'outsideScreen';
    /** Remaining rectangle in screen pixels for partial visibility only. */
    visibleBounds?: IOSUIRect;
    alpha: number;
    /** Product of view and ancestor alpha values when different from alpha. */
    effectiveAlpha?: number;
    /** Solid fill as #AARRGGBB before compositing. Omitted if unset, null if unavailable. */
    backgroundColor?: string | null;
  }
  interface IOSUIScreenshot {
    /** Absolute path to the saved image on the host filesystem. */
    filePath: string;
    width: number;
    height: number;
  }
  interface IOSDetailedUIScreenshot extends IOSUIScreenshot {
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
    /** Objective-C availability only; does not guarantee native bridge or XCTest readiness. */
    available: boolean;
    appId: string | null;
    /** Native MobileEasyUse version, or null when its symbol/runtime is unavailable. */
    releaseVersion: string | null;
  }

  /** Read target-process runtime metadata synchronously.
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
  /** Screen points for XCTest input. For tree(target, 0, 'screen'), divide pixel coordinates by layout(target).scale. */
  interface IOSScreenLocation {
    /** Absolute main-screen coordinate in the current interface orientation, in points (not pixels).
     * Must be finite and inside the foreground UIWindowScene's key window visible bounds.
     */
    x: number;
    /** Same coordinate space and bounds requirements as x. */
    y: number;
  }

  /** For temporary meuId targets from inspect.ui.tree, see IOSViewLocator.
   * Identifier/path targets use the native element query in the target App, using first-match UIView
   * semantics (no ambiguity error). Lookup, clipping and hit-testing run in one App main-queue turn.
   * A missing UIView fails; a hidden, detached or non-interactive target also fails.
   * The actual touch-down point must hit the target or a descendant through the App's
   * front-to-back window order in the target scene, including equal-level windows.
   * Pass-through windows are skipped. This precheck excludes other processes' system windows
   * and does not track changes after resolution. Raw coordinates do not require a target hit.
   * Only the clipped visible screen center/bounds and gesture endpoints are used for synthesis;
   * no XCTest element query is used. Requires a foreground UIWindowScene on the main screen.
   * Virtual accessibility elements without a UIView are not addressable by identifier/path;
   * use known coordinates.
   * Only UIView instances are accepted from ObjCBridge.Object; arbitrary ObjC objects are invalid.
   */
  type IOSScreenTarget = IOSViewTarget | IOSScreenLocation;
  interface IOSWaitOptions {
    /** Polling budget in milliseconds. Must be positive and finite; defaults to 5000. */
    timeoutMs?: number;
    /** Positive finite delay between checks in milliseconds, default 100. First check is immediate. */
    intervalMs?: number;
  }

  type IOSUiWaitState = IOSUiState;
  /** Drive rejects on failure. TIMEOUT can include the most recent predicate error. */
  interface IOSDriveError extends Error {
    code: string;
    lastCheckError?: string;
  }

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
    (actual: IOSViewTarget, message?: string): IOSTestElementMatchers;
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
     * Invalid selections or no matching tests reject. Selected tests run serially. A hook or test failure is recorded on its test and execution continues.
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
