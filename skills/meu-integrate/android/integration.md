# Android integration

Select the application module and requested debuggable variant. If several match, confirm which one to integrate. Pin the returned `releaseVersion` in the project’s existing version-management location. If the project has no existing convention, add the following to the root `gradle.properties` for either DSL. Replace the placeholder with the helper’s actual output.

```properties
mobileEasyUseRelease=<releaseVersion>
```

If the project already manages dependency versions elsewhere, use that value in the dependency declaration below.

## Add the repository and dependency

Use the project’s existing repository block. For `FAIL_ON_PROJECT_REPOS`, use `dependencyResolutionManagement.repositories` in settings. Add the dependency in the app module. Use `debugImplementation` for all debug flavors or the exact configuration (for example `internalDebugImplementation`) for a single flavor.

**Kotlin DSL**

```kotlin
// settings.gradle.kts, inside the repositories block
val meuHome = System.getenv("MEU_HOME") ?: "${System.getProperty("user.home")}/.meu"
maven { url = uri("$meuHome/android/maven") }

// app/build.gradle.kts, inside dependencies
val release = providers.gradleProperty("mobileEasyUseRelease").get()
add("debugImplementation", "com.agenteasyuse:mobile-easy-use:$release")
```

**Groovy DSL**

```groovy
// settings.gradle, inside the repositories block
def meuHome = System.getenv('MEU_HOME') ?: new File(System.getProperty('user.home'), '.meu')
maven { url = uri("${meuHome}/android/maven") }

// app/build.gradle, inside dependencies
def release = providers.gradleProperty('mobileEasyUseRelease').get()
add('debugImplementation', "com.agenteasyuse:mobile-easy-use:${release}")
```

The AAR manifest provider starts the runtime before `Application.onCreate()`. For manual startup, in the selected variant's manifest overlay, remove `com.agenteasyuse.mobileeasyuse.internal.MobileEasyUseInitProvider` with `tools:node="remove"`. Then call `MobileEasyUse.initialize()` from that variant's startup path. `MobileEasyUse.isLoaded()` reports whether the initializer loaded the runtime.

## Build and verify

1. Build the selected variant. Check its merged manifest for Instrumentation targeting the variant’s application ID and for the initializer provider in automatic mode. Confirm the APK includes `libmobile_easy_use.so` and its config for each packaged ABI.
2. Install and launch that APK. Find the device serial with `adb devices`. Use it for installation, forwarding and `--device`. For `--app`, use the installed variant’s final application ID, including any flavor or debug suffix (read it from the APK with `apkanalyzer manifest application-id <apk>`). Run `adb -s <serial> forward --no-rebind tcp:18484 tcp:8484` and use endpoint `127.0.0.1:18484` for the [shared runtime check](../SKILL.md#verify-the-installed-app).
3. Separately verify that a production APK excludes the MEU library and config when that build is available.
