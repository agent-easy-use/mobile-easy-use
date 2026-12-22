#!/usr/bin/env bash

set -euo pipefail

script_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
integration_dir="$(dirname "${script_dir}")"
sources_dir="${integration_dir}/Sources/Internal"
release_version_file="${integration_dir}/../VERSION"

if [[ ! -f "${release_version_file}" ]]; then
  echo "error: MobileEasyUse Release version is missing: ${release_version_file}" >&2
  exit 1
fi
release_version="$(tr -d '[:space:]' < "${release_version_file}")"
if [[ ! "${release_version}" =~ ^[0-9]+\.[0-9]+\.[0-9]+(-[0-9A-Za-z.-]+)?(\+[0-9A-Za-z.-]+)?$ ]]; then
  echo "error: invalid MobileEasyUse Release version: ${release_version}" >&2
  exit 1
fi

build_platform() {
  local platform_name="$1"
  local sdk_name="$2"
  local minimum_version_flag="$3"
  local binaries_dir="${integration_dir}/Binaries/${platform_name}"
  local runtime_path="${binaries_dir}/MobileEasyUseRuntime.dylib"
  local output_path="${binaries_dir}/MobileEasyUse.dylib"
  local temporary_dir
  local architecture
  local -a slices=()
  local bundle="${binaries_dir}/MEUTestHost.xctest"
  local developer
  developer="$(xcrun --sdk "$sdk_name" --show-sdk-platform-path)/Developer"
  local -a host_slices=()

  if [[ ! -f "${runtime_path}" ]]; then
    echo "error: MobileEasyUse runtime is missing: ${runtime_path}" >&2
    return 1
  fi

  temporary_dir="$(mktemp -d -t mobile-easy-use-ios-build)"
  trap 'rm -rf "${temporary_dir}"' RETURN

  for architecture in $(/usr/bin/lipo -archs "${runtime_path}"); do
    local slice_path="${temporary_dir}/MobileEasyUse-${architecture}.dylib"
    xcrun --sdk "${sdk_name}" clang \
      -fobjc-arc \
      -dynamiclib \
      -arch "${architecture}" \
      "${minimum_version_flag}" \
      -I "${sources_dir}" \
      -DMOBILE_EASY_USE_RELEASE_VERSION=\"${release_version}\" \
      "${sources_dir}/MEUVersion.c" \
      "${sources_dir}/MEULog.m" \
      "${sources_dir}/MEUScreenshot.m" \
      "${sources_dir}/MEUUIQuery.m" \
      -framework Foundation \
      -framework CoreGraphics \
      -framework UIKit \
      -Wl,-install_name,@loader_path/MobileEasyUse.dylib \
      -o "${slice_path}"
    slices+=("${slice_path}")

    # XCTest loads a separate bundle inside the app. Match the Runtime's architectures.
    local host_slice="${temporary_dir}/MEUTestHost-${architecture}"
    xcrun --sdk "$sdk_name" clang -fobjc-arc -bundle -arch "$architecture" \
      "$minimum_version_flag" \
      -F"$developer/Library/Frameworks" -F"$developer/Library/PrivateFrameworks" \
      -framework XCTest -framework Foundation -Wl,-rpath,@executable_path/Frameworks \
      "$integration_dir/Sources/MEUTestHost.m" -o "$host_slice"
    host_slices+=("$host_slice")
  done

  /usr/bin/lipo -create "${slices[@]}" -output "${output_path}"
  /usr/bin/codesign --force --sign - "${output_path}"

  mkdir -p "$bundle"
  /usr/bin/lipo -create "${host_slices[@]}" -output "$bundle/MEUTestHost"
  cat >"$bundle/Info.plist" <<'PLIST'
<?xml version="1.0" encoding="UTF-8"?>
<plist version="1.0"><dict>
  <key>CFBundleIdentifier</key><string>org.mobileeasyuse.MEUTestHost</string>
  <key>CFBundleExecutable</key><string>MEUTestHost</string>
  <key>CFBundlePackageType</key><string>BNDL</string>
  <key>CFBundleVersion</key><string>1</string>
  <key>CFBundleShortVersionString</key><string>1.0</string>
</dict></plist>
PLIST
  if /usr/bin/otool -L "${output_path}" \
    | /usr/bin/grep -q '@loader_path/MobileEasyUseRuntime.dylib'; then
    echo "error: ${output_path} must not link MobileEasyUseRuntime directly" >&2
    return 1
  fi
}

build_platform iphoneos iphoneos -miphoneos-version-min=14.0
build_platform iphonesimulator iphonesimulator -mios-simulator-version-min=14.0
