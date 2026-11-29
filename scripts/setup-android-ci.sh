#!/usr/bin/env bash
set -euo pipefail
sdk_root="${ANDROID_HOME:?ANDROID_HOME must be set by the Android runner}"
# GitHub's Ubuntu image already includes these packages; sdkmanager is not on PATH.
if [[ -f "$sdk_root/platforms/android-36/android.jar" && -x "$sdk_root/build-tools/35.0.0/aapt" ]]; then
  echo 'Required Android SDK 36 and Build Tools 35.0.0 are installed.'
  exit 0
fi
manager="$(find "$sdk_root/cmdline-tools" -type f -path '*/bin/sdkmanager' | sort -V | tail -n 1)"
if [[ -z "$manager" ]]; then
  echo 'Android command-line tools were not found on this runner.' >&2
  exit 1
fi
"$manager" "--sdk_root=$sdk_root" 'platforms;android-36' 'build-tools;35.0.0'
