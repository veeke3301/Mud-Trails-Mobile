#!/usr/bin/env bash
# Optional pinned command-line Android SDK; download only official archives.
set -euo pipefail
root="${1:-${MUD_ANDROID_TOOLS:-/tmp/mud-android35}}";mkdir -p "$root";cd "$root"
fetch(){ local uri="$1" file="$2" sha="$3"; if [[ ! -f "$file" ]]; then
 curl --fail --location --silent --show-error --retry 2 "$uri" -o "$file.part";echo "$sha  $file.part" | sha256sum -c -;mv "$file.part" "$file";
 else echo "$sha  $file" | sha256sum -c -;fi;}
fetch 'https://dl.google.com/android/repository/build-tools_r35_linux.zip' build-tools.zip bd3a4966912eb8b30ed0d00b0cda6b6543b949d5ffe00bea54c04c81e1561d88
fetch 'https://dl.google.com/android/repository/platform-35_r02.zip' platform.zip 0988cacad01b38a18a47bac14a0695f246bc76c1b06c0eeb8eb0dc825ab0c8e0
fetch 'https://repo.maven.apache.org/maven2/org/eclipse/jdt/ecj/3.40.0/ecj-3.40.0.jar' ecj.jar 05cc22a24e7982970f63a405fc6c820bc80b806f27f3c5a6236fc475f8f7152b
unzip -qo build-tools.zip -d build-tools
unzip -qo platform.zip 'android-35/android.jar' -d platform
