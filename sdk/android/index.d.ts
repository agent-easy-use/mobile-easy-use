/// <reference types="frida-gum" />

/**
 * Canonical API contract for generating Android probe scripts. Read this file alone for SDK usage.
 *
 * This file is documentation and code-generation context only. It is not
 * loaded into Frida. Load the built `android.js` once in the shared Bootstrap runtime
 * before loading business ES Modules that use the global Java, R, drive, override, inspect, element, common, Test,
 * and runtimeStatus APIs. These are globals, not imports from this file.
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
 * dispatch unless an API's JSDoc states a dispatch or caller-thread limitation.
 */
export {};

declare global {
  /** Public runtime namespaces. */
  const drive: Readonly<AndroidDriveApi>;
  const override: Readonly<AndroidOverrideRuntimeApi>;
  const inspect: Readonly<AndroidInspectApi>;
  const element: Readonly<AndroidElementApi>;
  const common: Readonly<AndroidCommonApi>;

  /** Input operations: IDs/paths resolve in the focused Window; View targets must be attached, shown, and non-empty.
   * Presses use the View center without checking which view receives the touch. Coordinates bypass lookup. All events target display 0.
   * drive schedules target resolution on the main thread; callers need no additional dispatch.
   * Input failures return ok:false, possibly after partial injection. Main-thread dispatch can throw or reject.
   * On success the events were accepted. Use drive.wait to check the resulting UI state.
   */
  interface AndroidDriveApi {
    /**
     * Resolve the target and inject one touchscreen DOWN/UP sequence with a fixed 16 ms press.
     * @example
     * const tap = await drive.click(R.id.submit_button);
     * if (tap.ok) await drive.wait(R.id.receipt, 'visible');
     */
    click(target: AndroidInputTarget): Promise<AndroidClickResult>;

    /**
     * Resolve the target and inject a fixed 600 ms touchscreen press; no duration parameter.
     * @example const result = await drive.longPress({ x: 120, y: 360 });
     */
    longPress(target: AndroidInputTarget): Promise<AndroidLongPressResult>;

    /**
     * Click the target (16 ms), wait 50 ms, then inject KeyCharacterMap text events through InputManager.
     * text must be non-empty and representable by KeyCharacterMap (arbitrary Unicode may fail).
     * Types into the focused field without clearing it. A text failure may occur after the click.
     * @example const result = await drive.input(R.id.form_input, "hello");
     */
    input(target: AndroidInputTarget, text: string): Promise<AndroidTargetInputResult>;

    /**
     * Drag for 300 ms. Request 60% of the target span along the gesture axis after intersecting
     * its bounds with display 0. Clamping the endpoints can shorten the gesture.
     * Coordinate targets use the whole display as bounds, centered on the supplied point.
     * direction describes finger movement, not the direction of newly revealed content.
     * @example const result = await drive.scroll(R.id.list, "up");
     */
    scroll(target: AndroidInputTarget, direction: AndroidScrollDirection): Promise<AndroidScrollResult>;

    /** Re-resolve the query on each poll, or check the same native instance when given a view.
     * A missing match satisfies none of the states, including hidden. Lookup errors are retried.
     * @example const ready = await drive.wait(R.id.submit_button, 'visible');
     */
    wait(
      target: AndroidResourceId | AndroidUiPath | Java.Wrapper,
      state: AndroidUiWaitState,
      options?: AndroidWaitOptions,
    ): Promise<AndroidWaitResult>;

    /** Poll one boolean predicate at a time. Exceptions retry; a non-boolean result yields INVALID_ARGUMENT.
     * The polling budget is checked after a false result or an exception. A late true succeeds;
     * a pending predicate can keep the wait open even after the caller's request times out.
     * @example const gone = await drive.waitUntil(async () => !(await inspect.ui.isExisting(['text::Loading'])));
     */
    waitUntil(predicate: () => boolean | Promise<boolean>, options?: AndroidWaitOptions): Promise<AndroidWaitResult>;
  }
  interface AndroidElementApi {
    /** Resolve an ID or a non-empty path from the focused window on main.
     * Each path step searches the preceding View and its descendants, without backtracking.
     * No focused window or matching View returns null. An unknown resource name or invalid ID rejects.
     * A matched View may be hidden.
     * Returns the actual runtime-class Frida wrapper; raw operations retain native thread requirements.
     * @example const view = await element.findUiView(R.id.submit_button);
     * @example const view = await element.findUiView(['id::R.id.form', 'text::Submit']);
     */
    findUiView(target: AndroidResourceId | AndroidUiPath): Promise<Java.Wrapper | null>;
  }
  interface AndroidCommonApi {
    /** Schedule work on main; only execution before the first await is guaranteed on main.
     * Returned promises are adopted. Callback errors reject; unavailable Java throws synchronously.
     * Never block waiting for the returned Promise.
     */
    runOnMainThread<T>(work: () => T | Promise<T>): Promise<T>;
    /** Name of the calling thread; null if unnamed or unavailable. No thread dispatch. */
    currentThreadName(): string | null;

  }
  /** Class-wide method selection; constructors unsupported. Supply argumentTypes for ambiguous overloads. */
  interface AndroidMethodDefinition { className: string; method: string; argumentTypes?: readonly string[]; filter?: (...args: any[]) => boolean }
  /** Keep the returned removal function in the session and await it during cleanup. */
  interface AndroidOverrideRuntimeApi {
    /** Return a fixed value or compute it synchronously from the method arguments.
     * When supplied, the synchronous filter selects the replacement only on literal true;
     * callback/filter errors are reported and fall back to the original method. Values use Java bridge conversions.
     * Rejects a method with an existing implementation, including an active method watch/override. */
    method(definition: AndroidMethodDefinition, returnInstead: any | ((...args: any[]) => any)): Promise<() => Promise<void>>;
    /** Write a direct value to a static field (className) or instance field (instance).
     * Removal restores the value saved at installation, overwriting any intervening app write. */
    field(definition: { field: string } & ({ className: string; instance?: never } | { instance: Java.Wrapper; className?: never }), value: any): Promise<() => Promise<void>>;
    /** At matching source hits, apply the named variable changes and then any earlyReturn.
     * Supply at least one change. Values may be constants or synchronous functions of the hit context.
     * Removing the breakpoint stops future changes. A failed removal can be retried. */
    source(definition: AndroidSourceDefinition, overrides: Record<string, any>, earlyReturn?: any): Promise<() => Promise<void>>;
    source(definition: AndroidSourceDefinition, overrides: Record<string, any> | undefined, earlyReturn: NonNullable<unknown> | null): Promise<() => Promise<void>>;
  }
  /** A failed capture may still contain partial data; do not infer absence from incomplete records.
   * Capacity limits or collection errors are reported through error, not thrown by this result type.
   */
  type AndroidInspectResult<T> = { ok: true; data: T[]; error: null } | { ok: false; data: T[]; error: string };
  /** Keep the watcher in the session. Await stop() in finally and inspect its final result. */
  interface AndroidWatcher<T> {
    /** Tracks removal. A watcher can remain registered after capture stops or cleanup fails. */
    readonly status: 'registered' | 'removed';
    /** Read a cumulative snapshot. Once stop begins, new reads return ok:false with empty data. */
    current(): Promise<AndroidInspectResult<T>>;
    /** Remove observation and return final cumulative records; repeated calls are supported.
     * Read data even when ok is false. If removal failed and status is registered, retry stop.
     * Caller-owned native references retain their own lifetime.
     * Method observation does not wait for running business calls to finish.
     */
    stop(): Promise<AndroidInspectResult<T>>;
  }
  type AndroidLogMethodWatcher<T> = AndroidWatcher<T>;
  interface AndroidLogRecord { timestamp: string; threadId: number; threadName: string | null; tag: string; level: string; message: string }
  interface AndroidMethodEnter { receiver: Java.Wrapper; args: any[] }
  interface AndroidMethodLeave extends AndroidMethodEnter { result: any; exception: any }
  /** Callbacks run synchronously on the intercepted thread. Returned records are not serialized
   * or deep-copied. A JS reference alone does not extend a borrowed native object's lifetime.
   * Prefer copying business values in the callback. To use a Java object later, return a
   * Java.retain(wrapper) reference and call $dispose() when finished. stop() does not dispose it.
   */
  interface AndroidMethodOptions {
    /** Fields to store at entry. Return a plain record synchronously. */
    enter?: (context: AndroidMethodEnter) => Record<string, any>;
    /** Fields to add at exit. A callback error is reported with partial data. */
    leave?: (context: AndroidMethodLeave) => Record<string, any>;
    /** Non-negative safe integer frame limit; omitted or zero disables stack capture. */
    stack?: number;
  }
  interface AndroidMethodFrame { className: string; methodName: string; signature: string; fileName: string | null; lineNumber: number | null }
  /** callId identifies a call within this watch. timestamp is recorded at entry.
   * durationMs is null while running or if timing was unavailable. */
  interface AndroidMethodRecord {
    callId: number; timestamp: string; threadId: number; threadName: string | null;
    status: "running" | "returned" | "threw"; durationMs: number | null;
    enter?: Record<string, any>; leave?: Record<string, any>; stack?: AndroidMethodFrame[];
  }
  interface AndroidSourceContext {
    /** Read a variable during this hit. Calls after the synchronous hit callback finishes throw. */
    get(name: string): any;
  }
  interface AndroidSourceDefinition { file: string; line: number; condition?: (context: AndroidSourceContext) => boolean }
  type AndroidSourceResult = AndroidInspectResult<AndroidSourceRecord> & {
    /** waiting means no executable method is bound yet. A bound location can still have zero hits. */
    location?: { status: 'waiting' | 'bound'; method: string | null };
  };
  interface AndroidSourceWatcher extends AndroidWatcher<AndroidSourceRecord> {
    current(): Promise<AndroidSourceResult>;
    stop(): Promise<AndroidSourceResult>;
  }
  /** Map output fields to variable names or synchronous callbacks that read the hit context. */
  type AndroidSourceCapture = Record<string, string | ((context: AndroidSourceContext) => any)>;
  interface AndroidSourceFrame { className: string; methodName: string; sourceFile: string | null; line: number | null }
  interface AndroidSourceOptions {
    capture?: AndroidSourceCapture;
    /** Integer frame limit in [0, 2147483647]; omitted or zero disables stack capture. */
    stack?: number;
  }
  interface AndroidSourceRecord {
    hitId: string; timestamp: string; threadId: number; threadName: string | null;
    capture?: Record<string, any>; stack?: AndroidSourceFrame[];
  }
  interface AndroidInspectApi {
    ui: AndroidInspectUiApi;
    log: {
      /** Independent exact TAG subscriptions; no regex. Supply a nonempty array of nonempty strings without NUL.
       * Collection stops accepting records at 10000 records or 2 * 1024 * 1024 UTF-16 text units;
       * current/stop report the capacity error with partial data. Still call stop to remove the subscription.
       */
      watch(tags: string[]): Promise<AndroidLogMethodWatcher<AndroidLogRecord>>;
    };
    method: {
      /** Java bridge values; original exceptions are preserved. Rejects an existing implementation,
       * including an active method watch/override. At most 10000 calls; excess calls report a capture error.
       * When supplied, filter receives the method arguments and must return true to record a call.
       */
      watch(definition: AndroidMethodDefinition, options?: AndroidMethodOptions): Promise<AndroidLogMethodWatcher<AndroidMethodRecord>>;
    };
    source: {
      /** Read a Host source file and match its declared package, basename and executable line, including classes prepared later. */
      watch(definition: AndroidSourceDefinition, options?: AndroidSourceOptions): Promise<AndroidSourceWatcher>;
    };
  }

  /** Native UI reads run on the main thread. For a valid query with no match, all five state
   * checks return false; tree, layout and targeted screenshots reject. Invalid queries can reject.
   */
  interface AndroidInspectUiApi {
    /** True when the query resolves. A supplied View still exists when detached. */
    isExisting(target: AndroidInspectUiTarget): Promise<boolean>;
    /** Requires a shown, attached View with effective alpha > 0.01 and a global visible rect intersecting the visible display frame. Overlap by other views is ignored. */
    isVisible(target: AndroidInspectUiTarget): Promise<boolean>;
    /** True when the target exists and fails the visibility check. */
    isHidden(target: AndroidInspectUiTarget): Promise<boolean>;
    /** Reads View.isFocused(). */
    isFocused(target: AndroidInspectUiTarget): Promise<boolean>;
    /** Own isEnabled() flag. */
    isEnabled(target: AndroidInspectUiTarget): Promise<boolean>;
    /** Root is depth 0; default 3; integer 0..64. Empty children may mean depth limit.
     * Node targets are Java.cast wrappers managed by bridge GC; optional $dispose() releases them early.
     * Node targets are usable inside the app. Return plain fields such as className and bounds to the host.
     * @example const { className, bounds } = await inspect.ui.tree(R.id.form, 0);
     */
    tree(target: AndroidInspectUiTarget, depth?: number): Promise<AndroidUITreeNode>;
    /** Local bounds in px. Local origin is (0,0). */
    layout(target: AndroidInspectUiTarget): Promise<AndroidUILocalLayout>;
    /** Parent bounds and the target's axis-aligned box in parent pixels. Requires a View parent. */
    layoutInParent(target: AndroidInspectUiTarget): Promise<AndroidUIRelativeLayout>;
    /** Root View bounds and target box in window pixels, including the root's window offset. Requires an attached window. */
    layoutInWindow(target: AndroidInspectUiTarget): Promise<AndroidUIRelativeLayout>;
    /** Display bounds and the target's unclipped box in screen pixels. Requires an attached View with a display. */
    layoutInScreen(target: AndroidInspectUiTarget): Promise<AndroidUIRelativeLayout>;
    /** Render the focused app window and save the image on the host. */
    screenshotWindow(): Promise<AndroidUIScreenshot>;
    /** Crop the target from its rendered window. Rejects if the target yields no image. */
    screenshotElement(target: AndroidInspectUiTarget): Promise<AndroidUIScreenshot>;
    /** Capture the target's owning window. By default the host draws a dashed 2 dp border
     * inside the target rectangle; an empty intersection rejects. Pass false for the original
     * window image with highlight set to null. Both modes require a target with a window.
     */
    screenshotElementInWindow(target: AndroidInspectUiTarget, highlight?: boolean): Promise<AndroidUIScreenshot>;
  }
  type AndroidInputTarget = AndroidInspectUiTarget | AndroidScreenLocation;
  type AndroidInspectUiTarget = AndroidResourceId | AndroidUiPath | Java.Wrapper;
  interface AndroidUITreeNode {
    className: string;
    target: Java.Wrapper;
    /** Local bounds in px, captured during traversal. */
    bounds: AndroidUIRect;
    children: AndroidUITreeNode[];
  }
  interface AndroidUIRect { x: number; y: number; width: number; height: number }
  interface AndroidUILocalLayout {
    bounds: AndroidUIRect;
    unit: 'px';
    /** Target Resources DisplayMetrics.density; dp = px / density. */
    density: number;
  }
  interface AndroidUIRelativeLayout extends AndroidUILocalLayout { targetBounds: AndroidUIRect }
  interface AndroidUIScreenshot {
    /** Absolute path to the saved image on the host filesystem. */
    filePath: string;
    width: number;
    height: number;
    format: 'png' | 'jpeg';
    unit: 'px';
    /** Captured region in screen pixels. */
    region: AndroidUIRect;
    /** Captured rectangle in root View pixels. */
    sourceBounds: AndroidUIRect;
    /** Border rectangle in output image pixels, or null when no border was drawn. */
    highlight: AndroidUIRect | null;
    capturedAt: string;
    captureMethod: 'view-draw';
  }

  interface AndroidRuntimeStatus {
    platform: 'android';
    /** Java availability only; does not guarantee UI, input, or bridge readiness. */
    available: boolean;
    appId: string | null;
    /** Native MobileEasyUse integration version, or null when Java is unavailable. */
    releaseVersion: string | null;
  }

  /** Read target-process runtime metadata synchronously. Throws if Java is available but the
   * integration class cannot be loaded. Does not wait for the application to initialize.
   * @example const status = runtimeStatus();
   */
  function runtimeStatus(): AndroidRuntimeStatus;

  /** Runtime IDs from the current application's package via Resources.getIdentifier().
   * Missing resources return 0 (not a valid UI target); unavailable Application throws.
   */
  interface AndroidResourceClass {
    readonly [resourceName: string]: number;
  }

  /** Dynamic, non-enumerable resource lookup; values are IDs, not resolved strings/colors.
   * @example const buttonId = R.id.submit_button;
   */
  interface AndroidR {
    readonly anim: AndroidResourceClass;
    readonly animator: AndroidResourceClass;
    readonly array: AndroidResourceClass;
    readonly attr: AndroidResourceClass;
    readonly bool: AndroidResourceClass;
    readonly color: AndroidResourceClass;
    readonly dimen: AndroidResourceClass;
    readonly drawable: AndroidResourceClass;
    readonly font: AndroidResourceClass;
    readonly fraction: AndroidResourceClass;
    readonly id: AndroidResourceClass;
    readonly integer: AndroidResourceClass;
    readonly interpolator: AndroidResourceClass;
    readonly layout: AndroidResourceClass;
    readonly menu: AndroidResourceClass;
    readonly mipmap: AndroidResourceClass;
    readonly navigation: AndroidResourceClass;
    readonly plurals: AndroidResourceClass;
    readonly raw: AndroidResourceClass;
    readonly string: AndroidResourceClass;
    readonly style: AndroidResourceClass;
    readonly transition: AndroidResourceClass;
    readonly xml: AndroidResourceClass;
    readonly [resourceType: string]: AndroidResourceClass;
  }

  type AndroidResourceId = number | `R.id.${string}`;

  /** id:: accepts a positive integer ID or R.id.name; text::, tag:: and class:: require non-empty values.
   * text:: uses Android's text search (may match substrings); tag:: matches a String tag.
   * class:: matches a full runtime class name case-sensitively, including subclasses.
   * Getters must synchronously return a View or null/undefined; Promises are unsupported.
   */
  type AndroidUiPathStep =
    | `id::${AndroidResourceId}`
    | `text::${string}`
    | `tag::${string}`
    | `class::${string}`
    | ((root: Java.Wrapper) => Java.Wrapper | null | undefined);

  /** Non-empty path. Each search includes the preceding View itself and its descendants. */
  type AndroidUiPath = readonly [AndroidUiPathStep, ...AndroidUiPathStep[]];

  type AndroidUiState = 'exists' | 'visible' | 'hidden' | 'focused' | 'enabled';

  interface AndroidScreenLocation {
    /** Absolute X in physical pixels on display 0; finite and non-negative. */
    x: number;
    /** Absolute Y in physical pixels on display 0; finite and non-negative. */
    y: number;
  }

  type AndroidInputTargetType = 'id' | 'path' | 'view' | 'location';
  /** Direction of the injected finger gesture; content normally moves in the opposite direction. */
  type AndroidScrollDirection = 'up' | 'down' | 'left' | 'right';

  type AndroidInputErrorCode =
    | 'INVALID_COORDINATES'
    | 'INVALID_ARGUMENT'
    | 'PERMISSION_DENIED'
    | 'INJECTION_REJECTED'
    | 'DISPLAY_UNAVAILABLE'
    | 'FOCUSED_WINDOW_UNAVAILABLE'
    | 'VIEW_NOT_FOUND'
    | 'VIEW_NOT_VISIBLE'
    | 'INVALID_TARGET'
    | 'BACKEND_UNAVAILABLE';

  interface AndroidInputError {
    code: AndroidInputErrorCode;
    message: string;
  }

  interface AndroidInputFailure<
    TAction extends 'click' | 'longPress' | 'scroll' | 'input',
  > {
    ok: false;
    action: TAction;
    error: AndroidInputError;
  }

  interface AndroidClickSuccess {
    ok: true;
    action: 'click';
    x: number;
    y: number;
    displayId: number;
    pressDurationMs: number;
    targetType: AndroidInputTargetType;
    resourceId?: number;
    injectedEvents: 2;
  }

  interface AndroidLongPressSuccess {
    ok: true;
    action: 'longPress';
    x: number;
    y: number;
    displayId: number;
    pressDurationMs: number;
    /** Same fixed 600 ms hold as pressDurationMs. */
    durationMs: number;
    targetType: AndroidInputTargetType;
    resourceId?: number;
    injectedEvents: 2;
  }

  interface AndroidScrollSuccess {
    ok: true;
    action: 'scroll';
    startX: number;
    startY: number;
    endX: number;
    endY: number;
    /** Requested gesture duration in milliseconds. */
    durationMillis: number;
    displayId: number;
    injectedEvents: number;
    direction: AndroidScrollDirection;
    targetType: AndroidInputTargetType;
    resourceId?: number;
  }

  interface AndroidTargetInputSuccess {
    ok: true;
    action: 'input';
    x: number;
    y: number;
    displayId: number;
    targetType: AndroidInputTargetType;
    resourceId?: number;
    /** Length of the supplied string in UTF-16 code units. */
    textLength: number;
    injectedEvents: number;
  }

  type AndroidClickResult = AndroidClickSuccess | AndroidInputFailure<'click'>;
  type AndroidLongPressResult = AndroidLongPressSuccess | AndroidInputFailure<'longPress'>;
  type AndroidScrollResult = AndroidScrollSuccess | AndroidInputFailure<'scroll'>;
  type AndroidTargetInputResult = AndroidTargetInputSuccess | AndroidInputFailure<'input'>;

  interface AndroidWaitOptions {
    /** Polling budget in milliseconds. Must be positive and finite; defaults to 5000. */
    timeoutMs?: number;
    /** Positive finite delay between checks in milliseconds, default 100. First check is immediate. */
    intervalMs?: number;
  }

  type AndroidUiWaitState = AndroidUiState;
  type AndroidWaitErrorCode = 'TIMEOUT' | 'INVALID_ARGUMENT';

  interface AndroidWaitError {
    code: AndroidWaitErrorCode;
    message: string;
    /** Most recent check error, when available on TIMEOUT. */
    lastCheckError?: string;
  }

  interface AndroidWaitSuccess {
    ok: true;
  }

  interface AndroidWaitFailure {
    ok: false;
    error: AndroidWaitError;
  }

  type AndroidWaitResult = AndroidWaitSuccess | AndroidWaitFailure;

  /** Dynamically resolved Android application resources, for example `R.id.submit_button`. */
  const R: AndroidR;

  const Test: Readonly<AndroidTestApi>;

  type AndroidTestCallback = () => unknown;
  type AndroidTestJsonValue = null | boolean | number | string
    | readonly AndroidTestJsonValue[] | { readonly [key: string]: AndroidTestJsonValue };

  /** Choose assertions by verification target:
   * - UI controls and properties: read with inspect.ui or native access on main, then assert the returned value.
   * - Visual appearance: use screenshot matchers.
   * - Native business objects and state: read primitive values or plain JSON snapshots,
   *   then use general-purpose matchers.
   *
   * Mismatches throw or reject with AssertionError.
   * Each matcher checks once. Await screenshot comparisons.
   */
  interface AndroidTestMatchers {
    /** Each .not flips the expected comparison result. Input and capture errors still propagate. */
    readonly not: this;
    /** Compare using Object.is; native wrappers use JavaScript reference identity. */
    toBe(expected: unknown): void;
    /** Structural comparison for acyclic plain JSON objects, arrays and primitive values.
     * Object key order is ignored; array order matters. Only own enumerable string keys are compared.
     * Native objects, Date, Map, Set and cyclic graphs are unsupported; inputs are not validated.
     */
    toEqual(expected: AndroidTestJsonValue): void;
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

  interface AndroidTestElementMatchers extends AndroidTestMatchers {
    /** Capture the current element through inspect.ui.screenshotElement, then compare on Host.
     * Use expect(target); baselinePath points to an existing Host PNG/JPEG.
     * CLI exec resolves relative paths against the CLI working directory, for both files and inline code.
     * MCP exec resolves them against the MCP process working directory.
     * Handles platform thread dispatch internally. No baseline updates or diff images.
     * Color threshold is 0.2; anti-alias differences are ignored. Size mismatch fails.
     * On mismatch, AssertionError actual/expected contain the captured/baseline Host paths.
     * Capture, missing-image, file/decoding/transport errors propagate, including under .not.
     * @example await Test.create().expect(R.id.submit_button).toMatchElementScreenshot('/absolute/baseline.png');
     */
    toMatchElementScreenshot(baselinePath: string, options?: {
      /** Allowed differing pixel ratio in [0, 1], inclusive. Defaults to 0. */
      maxDiffPixelRatio?: number;
    }): Promise<void>;
  }

  interface AndroidTestWindowMatchers extends AndroidTestMatchers {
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

  interface AndroidTestExpect {
    /** Create matchers for an actual value or UI target; message prefixes assertion failures. */
    (actual?: undefined, message?: string): AndroidTestWindowMatchers;
    (actual: AndroidInspectUiTarget, message?: string): AndroidTestElementMatchers;
    (actual: unknown, message?: string): AndroidTestMatchers;
  }

  type AndroidTestSelection = { describe?: undefined; test?: undefined }
    | { describe: string; test?: string };

  interface AndroidTestReference {
    describe: string;
    test: string;
  }

  interface AndroidTestFailure {
    phase: 'beforeEach' | 'test' | 'afterEach';
    name: string;
    message: string;
    stack: string;
    matcher?: string;
    /** Display strings, not native object references. */
    actual?: string;
    expected?: string;
  }

  interface AndroidTestResult extends AndroidTestReference {
    status: 'passed' | 'failed' | 'notRun';
    durationMs: number;
    errors: AndroidTestFailure[];
  }

  interface AndroidTestReport {
    ok: boolean;
    total: number;
    passed: number;
    failed: number;
    notRun: number;
    tests: AndroidTestResult[];
  }

  interface AndroidTestCollection {
    /** Register a non-nested group with a unique name; callback must be synchronous registration only.
     * An async callback or a returned thenable causes a synchronous TypeError.
     * Failed registration discards the group.
     */
    describe<T>(name: string, register: () => T extends PromiseLike<unknown> ? never : T): void;
    /** Register inside describe with a unique name; return or await all asynchronous work.
     * Returning false still passes. A thrown error or rejected promise fails the test.
     */
    test(name: string, callback: AndroidTestCallback): void;
    /** Await setup hooks in declaration order. A failure skips the remaining setup and the test body. */
    beforeEach(callback: AndroidTestCallback): void;
    /** All cleanup hooks are attempted in declaration order, even after setup/body failure.
     * Cleanup must tolerate partial setup. The test records each failure and its phase in errors[].
     */
    afterEach(callback: AndroidTestCallback): void;
    readonly expect: AndroidTestExpect;
    /** List registered test names in declaration order. */
    list(): AndroidTestReference[];
    /** Run all with no selection or {}; otherwise select a describe or a describe+test pair.
     * Invalid selections or no matching tests reject. Runs serially; after failure, remaining tests are notRun.
     * While running, registration and concurrent/nested runs across collections are rejected.
     * Test failures resolve with a report; check report.ok. Collections can run again after completion.
     */
    run(selection?: AndroidTestSelection): Promise<AndroidTestReport>;
  }

  interface AndroidTestApi {
    /** Create a collection with its own groups. Collections share one active run per SDK runtime.
     * @example
     * const { describe, test, expect, run } = Test.create();
     * describe('app', () => {
     *   test('runtime available', () => expect(runtimeStatus().available).toBe(true));
     * });
     * const report = await run();
     */
    create(): AndroidTestCollection;
  }
}
