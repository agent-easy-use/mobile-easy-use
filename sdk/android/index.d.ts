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
   * Input failures reject with an Error carrying code, possibly after partial injection.
   * On success the events were accepted. Use drive.wait to check the resulting UI state.
   */
  interface AndroidDriveApi {
    /**
     * Resolve the target and inject one touchscreen DOWN/UP sequence with a fixed 16 ms press.
     * @example
     * await drive.click(R.id.submit_button);
     * await drive.wait(R.id.receipt, 'visible');
     */
    click(target: AndroidScreenTarget): Promise<void>;

    /**
     * Resolve the target and inject a fixed 600 ms touchscreen press; no duration parameter.
     * @example await drive.longPress({ x: 120, y: 360 });
     */
    longPress(target: AndroidScreenTarget): Promise<void>;

    /**
     * Tap an editable Android text field, clear its contents, then enter the supplied text.
     * Pass an empty string to clear the field. Supports multilingual text and emoji.
     * Rejects with INPUT_CLEAR_FAILED if clearing fails or UNSUPPORTED_INPUT if the
     * field does not support text input or rejects or changes the supplied text.
     * @example await drive.input(R.id.form_input, "hello");
     */
    input(target: AndroidScreenTarget, text: string): Promise<void>;

    /**
     * Drag for 300 ms. Request 60% of the target span along the gesture axis after intersecting
     * its bounds with display 0. Clamping the endpoints can shorten the gesture.
     * Coordinate targets use the whole display as bounds, centered on the supplied point.
     * direction describes finger movement, not the direction of newly revealed content.
     * @example await drive.scroll(R.id.list, "up");
     */
    scroll(target: AndroidScreenTarget, direction: AndroidScrollDirection): Promise<void>;

    /** Re-resolve the query on each poll, or check the same native instance when given a view.
     * A missing match satisfies none of the states, including hidden. Lookup errors are retried.
     * @example await drive.wait(R.id.submit_button, 'visible');
     */
    wait(
      target: AndroidViewTarget,
      state: AndroidUiWaitState,
      options?: AndroidWaitOptions,
    ): Promise<void>;

    /** Poll one boolean predicate at a time. Exceptions retry; a non-boolean result yields INVALID_ARGUMENT.
     * The polling budget is checked after a false result or an exception. A late true succeeds;
     * a pending predicate can keep the wait open even after the caller's request times out.
     * @example await drive.waitUntil(async () => !(await inspect.ui.isExisting(['text::Loading'])));
     */
    waitUntil(predicate: () => boolean | Promise<boolean>, options?: AndroidWaitOptions): Promise<void>;
  }
  interface AndroidElementApi {
    /** Resolve a resource ID or path from the focused window on main.
     * Each path step searches the preceding View and its descendants, without backtracking.
     * A resource or path query returns null without a focused window. Invalid IDs and unknown resource names reject.
     * A standalone "meuId::12" from inspect.ui.tree looks up the View directly, regardless of window focus.
     * A missing match returns null.
     * A matched View may be hidden.
     * Returns the actual runtime-class Frida wrapper; raw operations retain native thread requirements.
     * @example const view = await element.findUiView(R.id.submit_button);
     * @example const view = await element.findUiView(['id::R.id.form', 'text::Submit']);
     */
    findUiView(target: AndroidViewLocator): Promise<Java.Wrapper | null>;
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
  /** Save the returned ID and await override.remove(id) when finished. */
  interface AndroidOverrideRuntimeApi {
    remove(overrideId: string): Promise<void>;
    list(): { overrideId: string; definition: object; error?: string }[];
    /** Return a fixed value or compute it synchronously from the method arguments.
     * When supplied, the synchronous filter selects the replacement only on literal true;
     * callback/filter errors are reported and fall back to the original method. Values use Java bridge conversions.
     * Rejects a method with an existing implementation, including an active method watch/override. */
    method(definition: AndroidMethodDefinition, returnInstead: any | ((...args: any[]) => any)): Promise<string>;
    /** Write a direct value to a static field (className) or instance field (instance).
     * Removal restores the value saved at installation, overwriting any intervening app write.
     * Installation and removal have no thread guarantee. The caller must meet any thread requirements of the target. */
    field(definition: { field: string } & ({ className: string; instance?: never } | { instance: Java.Wrapper; className?: never }), value: any): Promise<string>;
    /** At matching source hits, apply the named variable changes and then any earlyReturn.
     * Supply at least one change. Values may be constants or synchronous functions of the hit context.
     * The ID confirms registration. Binding may wait for class loading, and the line may never be hit.
     * Hit-time failures are not reported by source(), list(), or remove(). Trigger the app path and
     * verify the result.
     * Removing the breakpoint stops future changes. A failed removal can be retried. */
    source(definition: AndroidSourceDefinition, overrides: Record<string, any>, earlyReturn?: any): Promise<string>;
    source(definition: AndroidSourceDefinition, overrides: Record<string, any> | undefined, earlyReturn: NonNullable<unknown> | null): Promise<string>;
  }
  /** A failed capture may still contain partial data; do not infer absence from incomplete records.
   * Capacity limits or collection errors are reported through error, not thrown by this result type.
   */
  interface AndroidSnapshot<T> { data: T[]; error?: string }
  type AndroidLogSnapshot = AndroidSnapshot<AndroidLogRecord>;
  type AndroidMethodSnapshot = AndroidSnapshot<AndroidMethodRecord>;
  /** Include capture metadata when taking a screenshot. */
  interface AndroidScreenshotOptions { detailed?: boolean }
  interface AndroidRecordDetails { timestamp: string; threadId: number; threadName: string | null }
  type AndroidWatchId<T> = string & { readonly __snapshot: T };
  interface AndroidLogRecord extends AndroidRecordDetails { tag: string; level: string; message: string }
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
  /** The timestamp marks method entry.
   * durationMs is null while running or if timing was unavailable. */
  interface AndroidMethodRecord extends AndroidRecordDetails {
    status: "running" | "returned" | "threw"; durationMs: number | null;
    enter?: Record<string, any>; leave?: Record<string, any>; stack?: AndroidMethodFrame[];
  }
  interface AndroidSourceContext {
    /** Read a variable during this hit. Calls after the synchronous hit callback finishes throw. */
    get(name: string): any;
  }
  /** The 1-based source line must exist and contain more than whitespace or comments. */
  interface AndroidSourceDefinition { file: string; line: number; condition?: (context: AndroidSourceContext) => boolean }
  /** Map output fields to variable names or synchronous callbacks that read the hit context. */
  type AndroidSourceCapture = Record<string, string | ((context: AndroidSourceContext) => any)>;
  interface AndroidSourceFrame { className: string; methodName: string; fileName: string | null; lineNumber: number | null }
  interface AndroidSourceOptions {
    capture?: AndroidSourceCapture;
    /** Integer frame limit in [0, 2147483647]; omitted or zero disables stack capture. */
    stack?: number;
  }
  interface AndroidSourceRecord extends AndroidRecordDetails {
    capture?: Record<string, any>; stack?: AndroidSourceFrame[];
  }
  type AndroidSourceSnapshot = AndroidSnapshot<AndroidSourceRecord> & {
    /** A bound breakpoint may have zero matching hits. */
    location?: { status: 'waiting' | 'bound'; method: string | null };
  };
  interface AndroidInspectApi {
    /** Read cumulative records. Each record includes a timestamp and thread information. */
    current<T>(id: AndroidWatchId<T>): Promise<T>;
    current(id: string): Promise<AndroidSnapshot<unknown>>;
    /** Release the watch and return its final snapshot, including partial results on capture errors. */
    stop<T>(id: AndroidWatchId<T>): Promise<T>;
    stop(id: string): Promise<AndroidSnapshot<unknown>>;
    ui: AndroidInspectUiApi;
    log: {
      /** Observe Java/Kotlin android.util.Log.d/i/w/e calls by tag.
       * Independent exact TAG subscriptions; no regex. Supply a nonempty array of nonempty strings without NUL.
       * Collection stops accepting records at 10000 records or 2 * 1024 * 1024 UTF-16 text units;
       * current/stop report the capacity error with partial data. Still call stop to remove the subscription.
       */
      watch(tags: string[]): Promise<AndroidWatchId<AndroidLogSnapshot>>;
    };
    method: {
      /** Java bridge values; original exceptions are preserved. Rejects an existing implementation,
       * including an active method watch/override. At most 10000 calls; excess calls report a capture error.
       * When supplied, filter receives the method arguments and must return true to record a call.
       */
      watch(definition: AndroidMethodDefinition, options?: AndroidMethodOptions): Promise<AndroidWatchId<AndroidMethodSnapshot>>;
    };
    source: {
      /** Read a Host source file and match its declared package, basename and executable line, including classes prepared later. */
      watch(definition: AndroidSourceDefinition, options?: AndroidSourceOptions): Promise<AndroidWatchId<AndroidSourceSnapshot>>;
    };
  }

  /** Native UI reads run on the main thread. For a valid query with no match, all five state
   * checks return false. Tree, layout and targeted screenshots reject with ELEMENT_NOT_FOUND.
   * Invalid queries can reject.
   */
  interface AndroidInspectUiApi {
    /** True when the query resolves. A supplied View still exists when detached. */
    isExisting(target: AndroidViewTarget): Promise<boolean>;
    /** Requires a shown, attached View with effective alpha > 0.01 and a global visible rect intersecting the visible display frame. Overlap by other views is ignored. */
    isVisible(target: AndroidViewTarget): Promise<boolean>;
    /** True when the target exists and fails the visibility check. */
    isHidden(target: AndroidViewTarget): Promise<boolean>;
    /** Reads View.isFocused(). */
    isFocused(target: AndroidViewTarget): Promise<boolean>;
    /** Own isEnabled() flag. */
    isEnabled(target: AndroidViewTarget): Promise<boolean>;
    /** Root is depth 0; default 3; integer 0..64. Empty children may mean depth limit.
     * Specify space to include each node's position and size in pixels.
     * Use local for each node's own bounds, target for the query root's coordinates,
     * or parent for each node's immediate parent (local for a parentless root).
     * Window and screen require an attached view.
     * Node targets are Java.cast wrappers managed by bridge GC; optional $dispose() releases them early.
     * Each node includes a temporary meuId. Pass `meuId::${node.meuId}` as the target
     * to element.findUiView, drive or inspect.ui to select that exact View instance.
     * Node targets are usable inside the app. Return plain fields such as className and bounds to the host.
     * @example const { className, bounds } = await inspect.ui.tree(R.id.form, 0, 'local');
     */
    tree(target: AndroidViewTarget, depth?: number, space?: 'local' | 'parent' | 'target' | 'window' | 'screen'): Promise<AndroidUITreeNode>;
    /** Inspect one view on the UI thread. Returns actual size and native insets in px,
     * plus applicable layout rules.
     * Missing targets throw ELEMENT_NOT_FOUND.
     * For positions relative to a container, use tree(container, 2, 'target').
     * @example const { width, height } = await inspect.ui.layout(R.id.form);
     */
    layout(target: AndroidViewTarget): Promise<AndroidUILayout>;
    /** Inspect geometric visibility, alpha, background, transform, text and image on the UI thread.
     * Missing targets throw ELEMENT_NOT_FOUND. Other views covering the target are ignored.
     * @example const style = await inspect.ui.style('meuId::12');
     */
    style(target: AndroidViewTarget): Promise<AndroidUIStyle>;
    /** Render the focused app window and save the image on the host. */
    screenshotWindow(options: { detailed: true }): Promise<AndroidDetailedUIScreenshot>;
    screenshotWindow(options?: AndroidScreenshotOptions): Promise<AndroidUIScreenshot>;
    /** Crop the target from its rendered window. Rejects if the target yields no image. */
    screenshotElement(target: AndroidViewTarget, options: { detailed: true }): Promise<AndroidDetailedUIScreenshot>;
    screenshotElement(target: AndroidViewTarget, options?: AndroidScreenshotOptions): Promise<AndroidUIScreenshot>;
    /** Capture the target's owning window. By default the host draws a dashed 2 dp border
     * inside the target rectangle; an empty intersection rejects. Pass false for the original
     * window image. Detailed results then have a null highlight. Both modes require a target with a window.
     */
    screenshotElementInWindow(target: AndroidViewTarget, highlight: boolean | undefined, options: { detailed: true }): Promise<AndroidDetailedUIScreenshot>;
    screenshotElementInWindow(target: AndroidViewTarget, highlight?: boolean, options?: AndroidScreenshotOptions): Promise<AndroidUIScreenshot>;
  }
  /** Locate a View by resource ID or name, UI path or temporary meuId.
   * Pass a node's meuId from inspect.ui.tree as a standalone string (e.g. "meuId::12").
   * It expires when the View is released, the session ends or the app exits.
   * Use a stable resource name or path for reusable scripts.
   */
  type AndroidViewLocator = AndroidResourceId | `meuId::${number}` | AndroidUiPath;
  type AndroidViewTarget = AndroidViewLocator | Java.Wrapper;
  type AndroidScreenTarget = AndroidViewTarget | AndroidScreenLocation;
  interface AndroidUITreeNode {
    /** Temporary View identity for meuId::12. Expires when the session ends or the app exits. */
    meuId: number;
    className: string;
    target: Java.Wrapper;
    /** Position and size in pixels in the specified coordinate space. */
    bounds?: AndroidUIRect;
    /** Present when the view has a resolvable resource ID (`R.id.<name>`, `android.R.id.<name>`, or `pkg:type/name`). */
    resourceId?: string;
    /** Present for non-empty, non-password `TextView` text. */
    text?: string;
    /** Present for non-empty `contentDescription`. */
    contentDescription?: string;
    children: AndroidUITreeNode[];
  }
  interface AndroidUIRect { x: number; y: number; width: number; height: number }
  interface AndroidUIInsets { left: number; top: number; right: number; bottom: number }
  interface AndroidUILayout {
    className: string;
    unit: 'px';
    width: number;
    height: number;
    /** dp = px / density. */
    density: number;
    padding: AndroidUIInsets;
    /** Declared width and height rules when the view has layout parameters. */
    layoutParams?: {
      width: number | 'match_parent' | 'wrap_content';
      height: number | 'match_parent' | 'wrap_content';
    };
    /** Minimum width in px when greater than zero. */
    minWidth?: number;
    /** Minimum height in px when greater than zero. */
    minHeight?: number;
  }
  interface AndroidUIStyle {
    /** TextView and subclasses, excluding password fields. Layout fields appear once laid out. */
    text?: {
      /** Source text before display transformations. */
      content: string;
      /** Base text size in px and current text color in #AARRGGBB. */
      fontSize: number;
      color: string;
      lineCount?: number;
      /** Layout widths in px, including trailing whitespace. */
      lineWidths?: number[];
      /** Whether Android applied an ellipsis in any line. */
      ellipsized?: boolean;
      /** Only when ellipsized. Preserves explicit breaks, omits soft wraps. */
      displayedText?: string;
    };
    /** ImageView with a drawable. Dimensions in px for the current bitmap when available. */
    image?: {
      bitmapWidth?: number;
      bitmapHeight?: number;
      scaleType: 'MATRIX' | 'FIT_XY' | 'FIT_START' | 'FIT_CENTER' | 'FIT_END'
        | 'CENTER' | 'CENTER_CROP' | 'CENTER_INSIDE';
    };
    className: string;
    unit: 'px';
    density: number;
    /** Non-default components. Translations and pivots in px, rotations in degrees.
     * A scale or rotation includes both pivot coordinates. */
    transform?: {
      translationX?: number; translationY?: number; translationZ?: number;
      scaleX?: number; scaleY?: number;
      rotation?: number; rotationX?: number; rotationY?: number;
      pivotX?: number; pivotY?: number;
    };
    /** Both full and partial satisfy isVisible. */
    visible: 'full' | 'partial' | 'none';
    /** One observed cause for partial or none. transparent means combined opacity ≤ 0.01. */
    visibilityReason?: 'detached' | 'hidden' | 'ancestorHidden' | 'windowHidden' | 'transparent'
      | 'zeroSize' | 'clipped' | 'outsideWindow';
    /** Remaining rectangle in screen pixels for partial visibility only. */
    visibleBounds?: AndroidUIRect;
    alpha: number;
    /** Product of view and ancestor alpha values when different from alpha. */
    effectiveAlpha?: number;
    /** Solid fill as #AARRGGBB before compositing. Omitted if unset, null if unavailable. */
    backgroundColor?: string | null;
  }
  interface AndroidUIScreenshot {
    /** Absolute path to the saved image on the host filesystem. */
    filePath: string;
    width: number;
    height: number;
  }
  interface AndroidDetailedUIScreenshot extends AndroidUIScreenshot {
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

  type AndroidResourceId = number | `R.id.${string}` | `android.R.id.${string}`;

  /** id:: accepts a positive integer ID, R.id.name or android.R.id.name; text::, tag:: and class:: require non-empty values.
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

  /** Direction of the injected finger gesture; content normally moves in the opposite direction. */
  type AndroidScrollDirection = 'up' | 'down' | 'left' | 'right';

  interface AndroidWaitOptions {
    /** Polling budget in milliseconds. Must be positive and finite; defaults to 5000. */
    timeoutMs?: number;
    /** Positive finite delay between checks in milliseconds, default 100. First check is immediate. */
    intervalMs?: number;
  }

  type AndroidUiWaitState = AndroidUiState;
  /** Drive rejects on failure. TIMEOUT can include the most recent predicate error. */
  interface AndroidDriveError extends Error {
    code: string;
    lastCheckError?: string;
  }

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
    (actual: AndroidViewTarget, message?: string): AndroidTestElementMatchers;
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
     * Invalid selections or no matching tests reject. Selected tests run serially. A hook or test failure is recorded on its test and execution continues.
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
