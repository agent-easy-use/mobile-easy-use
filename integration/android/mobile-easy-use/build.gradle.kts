plugins {
    id("com.android.library")
    id("maven-publish")
}

val releaseVersion = rootProject.file("../VERSION").readText().trim()

group = "com.agenteasyuse"
version = releaseVersion

android {
    namespace = "com.agenteasyuse.mobileeasyuse"
    compileSdk = 35

    defaultConfig {
        minSdk = 24
        externalNativeBuild {
            cmake {
                arguments += listOf(
                    "-DMEU_JDK_INCLUDE=${System.getProperty("java.home")}/include",
                    "-DANDROID_STL=c++_static",
                )
            }
        }
        consumerProguardFiles("consumer-rules.pro")
        buildConfigField("String", "MOBILE_EASY_USE_RELEASE_VERSION", "\"$releaseVersion\"")
    }

    externalNativeBuild {
        cmake {
            path = file("src/main/cpp/CMakeLists.txt")
            version = "3.22.1"
        }
    }

    buildFeatures {
        buildConfig = true
    }

    publishing {
        singleVariant("release") {
            withSourcesJar()
        }
    }
}

publishing {
    publications {
        register<MavenPublication>("release") {
            groupId = "com.agenteasyuse"
            artifactId = "mobile-easy-use"
            version = project.version.toString()

            afterEvaluate {
                from(components["release"])
            }
        }
    }

    repositories {
        maven {
            name = "local"
            url = rootProject.layout.buildDirectory
                .dir("maven-repository")
                .get()
                .asFile
                .toURI()
        }
    }
}

// Source builds consume classes.jar. APK integration copies the same code as a standalone DEX.
val releaseDex = tasks.register<Exec>("compileReleaseDex") {
    val jar = files(tasks.matching { it.name == "syncReleaseLibJars" })
        .asFileTree.matching { include("**/classes.jar") }
    val sdk = androidComponents.sdkComponents.sdkDirectory.get().asFile
    val d8 = sdk.resolve("build-tools/35.0.0/d8")
    val platform = sdk.resolve("platforms/android-${android.compileSdk}/android.jar")
    val minApi = android.defaultConfig.minSdk!!
    val output = layout.buildDirectory.dir("meu-dex/release").get().asFile
    inputs.files(jar, d8, platform)
    inputs.property("minApi", minApi)
    outputs.dir(output)
    doFirst {
        output.mkdirs()
        commandLine(d8, "--min-api", minApi, "--lib", platform, "--output", output, jar.singleFile)
    }
    doLast {
        check(output.listFiles()?.singleOrNull()?.name == "classes.dex") { "Expected a single MEU DEX" }
    }
}

tasks.withType<Zip>().configureEach {
    if (name == "bundleReleaseAar") from(releaseDex)
}
