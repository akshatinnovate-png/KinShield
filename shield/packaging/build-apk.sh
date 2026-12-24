#!/bin/sh
# Builds KinShield.apk without Gradle: aapt2 → javac → d8 → zipalign → apksigner.
#   ANDROID_HOME=/path/to/sdk sh shield/packaging/build-apk.sh [out.apk]
# Needs build-tools and one platform (36 used). Signs with android/kinshield.keystore, made on first use and never committed:
# keep that file, because Android only accepts updates signed with the same one. Set KEYPASS for a real release.
set -e
cd "$(dirname "$0")/android"
ROOT=../..; OUT=build; APK=${1:-$OUT/KinShield.apk}; KEYPASS=${KEYPASS:-kinshield-test}
BT=$(ls -d "$ANDROID_HOME"/build-tools/* | sort -V | tail -1); JAR=$(ls "$ANDROID_HOME"/platforms/*/android.jar | sort -V | tail -1)
# GUARD=1 adds KinShield Guard, which reads notifications. Google Play Protect in India refuses such apps when they are downloaded
# outside the Play Store, and we do not ask anyone to switch it off: install this build from a computer with  adb install
MAN=AndroidManifest.xml
rm -rf $OUT/gen $OUT/classes $OUT/dex $OUT/assets $OUT/unsigned.apk $OUT/aligned.apk && mkdir -p $OUT/gen $OUT/classes $OUT/dex $OUT/assets/www
[ -z "$GUARD" ] || { python3 guard.py > $OUT/AndroidManifest.xml; MAN=$OUT/AndroidManifest.xml; }
for d in manifest.webmanifest assets css js data vendor; do cp -r $ROOT/$d $OUT/assets/www/; done
cp $ROOT/guard.html $OUT/assets/www/; cp $ROOT/app.html $OUT/assets/www/index.html # index.html is the web home page, app.html is the app
"$BT/aapt2" compile --dir res -o $OUT/res.zip
"$BT/aapt2" link -I "$JAR" --manifest $MAN -A $OUT/assets -0 wasm --min-sdk-version 24 --target-sdk-version 36 \
  --version-code 40 --version-name 4.0.0 --java $OUT/gen -o $OUT/unsigned.apk $OUT/res.zip
javac --release 11 -nowarn -Xlint:-options -classpath "$JAR" -d $OUT/classes $(find src $OUT/gen -name '*.java')
"$BT/d8" --release --min-api 24 --lib "$JAR" --output $OUT/dex $(find $OUT/classes -name '*.class')
(cd $OUT/dex && zip -q ../unsigned.apk classes.dex)
"$BT/zipalign" -f -p 4 $OUT/unsigned.apk $OUT/aligned.apk
[ -f kinshield.keystore ] || keytool -genkeypair -keystore kinshield.keystore -storepass "$KEYPASS" -keypass "$KEYPASS" -alias kinshield -keyalg RSA -keysize 3072 -validity 10000 -dname "CN=KinShield" 2>/dev/null
"$BT/apksigner" sign --ks kinshield.keystore --ks-pass "pass:$KEYPASS" --out "$APK" $OUT/aligned.apk
"$BT/apksigner" verify "$APK"
"$BT/aapt2" dump permissions "$APK" | grep -q INTERNET && { echo "This build can reach the internet. It must not."; exit 1; }
ls -la "$APK"
