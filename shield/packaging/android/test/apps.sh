#!/bin/sh
# Builds three pretend apps for the device tests: a UPI app with a shop, something with AnyDesk's name, and a chat app with WhatsApp's.
set -e; cd "$(dirname "$0")"; O=../build/test; rm -rf $O; mkdir -p $O/upi $O/chat $O/dupi $O/dchat
BT=$(ls -d "$ANDROID_HOME"/build-tools/* | sort -V | tail -1); JAR=$(ls "$ANDROID_HOME"/platforms/*/android.jar | sort -V | tail -1)
for n in upi:src chat:src-chat; do javac --release 11 -nowarn -Xlint:-options -cp "$JAR" -d $O/${n%:*} ${n#*:}/*/*.java; "$BT/d8" --min-api 24 --lib "$JAR" --output $O/d${n%:*} $(find $O/${n%:*} -name '*.class'); done
for n in upi anydesk chat; do
  "$BT/aapt2" link -I "$JAR" --manifest $n.xml --min-sdk-version 26 --target-sdk-version 33 --version-code 1 --version-name 1 -o $O/$n.u
  [ $n = anydesk ] || (cd $O/d$n && zip -q ../$n.u classes.dex)
  "$BT/zipalign" -f 4 $O/$n.u $O/$n.a; "$BT/apksigner" sign --ks ../kinshield.keystore --ks-pass "pass:${KEYPASS:-kinshield-test}" --out $O/$n.apk $O/$n.a
done; ls $O/*.apk
