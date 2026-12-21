# Android source integration

If you cannot [integrate a compiled app](./integration.md), add MEU to your project at build time. Choose the app module and debug variant. Scope the MEU dependency to that variant to keep it out of production builds.

## 1. Prepare the local Maven repository

```sh
meu integrate --prepare android
```

The CLI prepares a compatible release. Build with the same `MEU_HOME` as the CLI (default `~/.meu`).

Save the returned `releaseVersion` and `repositoryPath`.

## 2. Add the repository and dependency

In your app’s `settings.gradle.kts`, add the local repository to `dependencyResolutionManagement.repositories` using Kotlin DSL.

```kotlin
val meuHome = System.getenv("MEU_HOME") ?: "${System.getProperty("user.home")}/.meu"

dependencyResolutionManagement {
    repositories {
        // Keep existing repositories
        maven { url = uri("$meuHome/android/maven") }
    }
}
```

Add `mobileEasyUseRelease=<releaseVersion>` to the project’s `gradle.properties` using the version from the command. Update the app module’s `build.gradle.kts` as follows.

```kotlin
val mobileEasyUseRelease: String by project

dependencies {
    debugImplementation("com.agenteasyuse:mobile-easy-use:$mobileEasyUseRelease")
}
```

For a specific variant such as `internalDebug`, use `add("internalDebugImplementation", …)`. The AAR initialization provider starts the runtime before `Application.onCreate()`.

## 3. Build and check the app

Build the selected variant, for example with `./gradlew :app:assembleDebug`. In the merged manifest, check that `android.app.Instrumentation` targets the final application ID. For automatic startup, also check for `MobileEasyUseInitProvider`.

```sh
meu integrate app.apk --check
```

Once the check passes, [install and connect](./integration.md#install) using this build. Skip the packaging step.
