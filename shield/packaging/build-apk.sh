#!/bin/sh
# Builds Rakshak.apk without Gradle: aapt2 → javac → d8 → zipalign → apksigner
set -e
JBIN="/c/Program Files/Java/jdk-26.0.2.1/bin"; export PATH="$PATH:$JBIN"
cd "$(dirname "$0")"
BT=$(ls -d android-sdk/bt/*/ | head -1); PF=$(ls -d android-sdk/pf/*/ | head -1)
JAR="$PF/android.jar"; OUT=android/build
rm -rf $OUT && mkdir -p $OUT/gen $OUT/classes $OUT/dex $OUT/assets/www
SRC=${SRC:-../rakshak}; cp -r $SRC/index.html $SRC/manifest.webmanifest $SRC/sw.js $SRC/assets $SRC/css $SRC/js $SRC/data $SRC/vendor $OUT/assets/www/
[ ! -f $SRC/app.html ] || cp $SRC/app.html $OUT/assets/www/index.html  # KinShield: index.html is the web home page, app.html is the app
"$BT/aapt2" compile --dir android/res -o $OUT/res.zip
"$BT/aapt2" link -I "$JAR" --manifest android/AndroidManifest.xml -A $OUT/assets --min-sdk-version 24 --target-sdk-version 36 \
  --version-code 5 --version-name 3.0.0 --java $OUT/gen -o $OUT/unsigned.apk $OUT/res.zip
javac --release 11 -nowarn -classpath "$JAR" -d $OUT/classes $(find android/src $OUT/gen -name '*.java') 2>&1 | grep -v "warning" || true
"$BT/d8.bat" --release --min-api 24 --lib "$JAR" --output $OUT/dex $(find $OUT/classes -name '*.class')
cp $OUT/unsigned.apk $OUT/with-dex.apk
python -c "import zipfile,sys;z=zipfile.ZipFile(sys.argv[1],'a',zipfile.ZIP_DEFLATED);z.write(sys.argv[2],'classes.dex');z.close()" $OUT/with-dex.apk $OUT/dex/classes.dex
"$BT/zipalign" -f -p 4 $OUT/with-dex.apk $OUT/aligned.apk
[ -f android/rakshak.keystore ] || keytool -genkeypair -keystore android/rakshak.keystore -storepass rakshak123 -keypass rakshak123 \
  -alias rakshak -keyalg RSA -keysize 2048 -validity 10000 -dname "CN=Rakshak, O=Rakshak, C=IN" >/dev/null 2>&1
"$BT/apksigner.bat" sign --ks android/rakshak.keystore --ks-pass pass:rakshak123 --key-pass pass:rakshak123 --out ../release/Rakshak.apk $OUT/aligned.apk
"$BT/apksigner.bat" verify --print-certs ../release/Rakshak.apk | head -2
ls -la ../release/Rakshak.apk
