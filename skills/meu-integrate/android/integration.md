# Android integration

Select the application module and requested debuggable variant. If several match, confirm which one to integrate. Pin the returned `releaseVersion` in the project’s existing version-management location. If the project has no existing convention, add the following to the root `gradle.properties` for either DSL. Replace the placeholder with the value from `meu integrate --prepare android`.

```properties
mobileEasyUseRelease=<releaseVersion>
```

If the project already manages dependency versions elsewhere, use that value in the dependency declaration below.

## Add the repository and dependency

Use the project’s existing repository block. For `FAIL_ON_PROJECT_REPOS`, use `dependencyResolutionManagement.repositories` in settings. Add the dependency in the app module. Use `debugImplementation` for all debug flavors or the exact configuration (for example `internalDebugImplementation`) for a single flavor. Keep the MEU dependency out of production variants.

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

## Build

Build the selected variant and run `meu integrate app.apk --check`. Confirm that the merged manifest declares `android.app.Instrumentation` targeting the variant’s final application ID. For automatic startup, also check for `MobileEasyUseInitProvider`.

Continue with [runtime verification](../SKILL.md#verify-the-installed-app).
