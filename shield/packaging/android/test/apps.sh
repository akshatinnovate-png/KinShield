#!/bin/sh
# Builds two pretend apps for the device test: a UPI app with a shop, and something with AnyDesk's name.
set -e; cd "$(dirname "$0")"; O=../build/test; rm -rf $O; mkdir -p $O/c $O/d
BT=$(ls -d "$ANDROID_HOME"/build-tools/* | sort -V | tail -1); JAR=$(ls "$ANDROID_HOME"/platforms/*/android.jar | sort -V | tail -1)
javac --release 11 -nowarn -Xlint:-options -cp "$JAR" -d $O/c src/t/*.java; "$BT/d8" --min-api 24 --lib "$JAR" --output $O/d $O/c/t/*.class
for n in upi anydesk; do
  "$BT/aapt2" link -I "$JAR" --manifest $n.xml --min-sdk-version 24 --target-sdk-version 33 --version-code 1 --version-name 1 -o $O/$n.u
  [ $n = anydesk ] || (cd $O/d && zip -q ../$n.u classes.dex)
  "$BT/zipalign" -f 4 $O/$n.u $O/$n.a; "$BT/apksigner" sign --ks ../kinshield.keystore --ks-pass "pass:${KEYPASS:-kinshield-test}" --out $O/$n.apk $O/$n.a
done; ls $O/*.apk
