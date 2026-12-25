#!/usr/bin/env bash
# Only assets/index.html is packaged, never APKs, logs, credentials or user data.
set -euo pipefail
umask 077
here="$(cd "$(dirname "$0")" && pwd)";root="$(cd "$here/.." && pwd)";ws="$(cd "$root/.." && pwd)"
html="${1:-$root/dist/index.html}";out="${2:-$root/dist/Mud-Trails-Mobile-0.2.apk}"
[[ -f "$html" && ! -L "$html" && "$out" == *.apk ]] || { echo 'Usage: build.sh index.html Output.apk';exit 64; }
mkdir -p "$(dirname "$out")";out="$(cd "$(dirname "$out")" && pwd)/$(basename "$out")"
tools="${MUD_ANDROID_TOOLS:-$ws/.qa-tools/android35}";bt="$tools/build-tools/android-15";platform="$tools/platform/android-35/android.jar"
sdk="${ANDROID_HOME:-${ANDROID_SDK_ROOT:-}}";if [[ -n "$sdk" && -x "$sdk/build-tools/35.0.0/aapt2" && -f "$sdk/platforms/android-35/android.jar" ]];then bt="$sdk/build-tools/35.0.0";platform="$sdk/platforms/android-35/android.jar";fi
key="${MUD_SIGNING_KEY:-$ws/mud-trails-private/mudtrails-test.p12}";pass="${MUD_SIGNING_PASSFILE:-$ws/mud-trails-private/passfile}";alias="${MUD_SIGNING_ALIAS:-mudtrails-local}"
[[ -x "$bt/aapt2" && -f "$platform" ]] || { echo 'Missing SDK 35 (see bootstrap-tools.sh).';exit 1; }
[[ -f "$key" && -f "$pass" ]] || { echo 'Signing credentials not found; see README.md.';exit 1; }
fp="$(keytool -exportcert -alias "$alias" -keystore "$key" -storepass:file "$pass"|sha256sum|cut -d' ' -f1)"
expect="${MUD_EXPECT_CERT:-$(cat "$here/test-cert.sha256")}";[[ "$fp" == "$expect" ]] || { echo 'Wrong signing identity.';exit 1; }
tmp="$(mktemp -d "${TMPDIR:-/tmp}/mudtrails-build.XXXXXXXX")";trap 'rm -rf -- "$tmp"' EXIT
mkdir "$tmp/classes" "$tmp/dex" "$tmp/assets";cp "$html" "$tmp/assets/index.html"
"$bt/aapt2" compile --dir "$here/res" -o "$tmp/resources.zip"
"$bt/aapt2" link -I "$platform" --manifest "$here/AndroidManifest.xml" -A "$tmp/assets" "$tmp/resources.zip" -o "$tmp/resources.apk"
src="$here/src/org/mudtrails/mobile/TrailActivity.java"
# Optional: reuse unchanged DEX only from the exact verified original 0.1 APK.
# The standalone clean-build default compiles source; the safe fast path pins both APK and source.
if [[ -n "${MUD_BASE_APK:-}" ]]; then
 [[ "$(sha256sum "$MUD_BASE_APK" | cut -d' ' -f1)" == "366a4543f45e97b5118cbe41cb43d9d1880dcb767deec0973273b2d851068b1d" ]]
 [[ "$(sha256sum "$src" | cut -d' ' -f1)" == "85def02b314a0df75b8283560831e100c6ebb3812dedf79ee66d2915d5bbabec" ]]
 unzip -p "$MUD_BASE_APK" classes.dex > "$tmp/dex/classes.dex"
else
if command -v javac >/dev/null && [[ ! -f "$tools/ecj.jar" ]];then
 javac -encoding UTF-8 -source 8 -target 8 -bootclasspath "$platform:$bt/core-lambda-stubs.jar" -d "$tmp/classes" "$src";
else
 java -jar "$tools/ecj.jar" -encoding UTF-8 -source 8 -target 8 -bootclasspath "$platform:$bt/core-lambda-stubs.jar" -d "$tmp/classes" "$src";
fi
mapfile -t cls < <(find "$tmp/classes" -type f -name '*.class' | LC_ALL=C sort)
"$bt/d8" --release --min-api 23 --lib "$platform" --output "$tmp/dex" "${cls[@]}"
fi
python3 - "$tmp" <<'PY'
import sys,zipfile
from pathlib import Path
p=Path(sys.argv[1])
with zipfile.ZipFile(p/'resources.apk') as ip,zipfile.ZipFile(p/'unsigned.apk','w') as op:
 for name in sorted(ip.namelist()+['classes.dex']):
  info=zipfile.ZipInfo(name,(2020,1,1,0,0,0));info.external_attr=0o100644<<16
  data=(p/'dex/classes.dex').read_bytes() if name=='classes.dex' else ip.read(name)
  op.writestr(info,data,compress_type=zipfile.ZIP_DEFLATED if name=='assets/index.html' else zipfile.ZIP_STORED,compresslevel=9)
PY
"$bt/zipalign" -P 16 -f 4 "$tmp/unsigned.apk" "$tmp/aligned.apk"
"$bt/apksigner" sign --ks "$key" --ks-key-alias "$alias" --ks-pass "file:$pass" --min-sdk-version 23 --v4-signing-enabled false --out "$tmp/signed.apk" "$tmp/aligned.apk"
python3 "$here/verify.py" "$bt" "$tmp/signed.apk" "$html" "$expect"
cp "$tmp/signed.apk" "$out";chmod 644 "$out";sha256sum "$out"
