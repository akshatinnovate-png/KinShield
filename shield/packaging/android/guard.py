"""Prints the manifest of the Guard build: the ordinary one, plus what KinShield Guard needs. Still no internet permission."""
import os
here = os.path.dirname(os.path.abspath(__file__)); s = open(os.path.join(here, 'AndroidManifest.xml'), encoding='utf-8').read()
# Bank apps people are told to send large sums from. UPI apps are found by asking Android who opens upi: links. Keep in step with BANKS in Guard
BANKS = ['com.sbi.lotusintouch', 'com.sbi.SBIFreedomPlus', 'com.csam.icici.bank.imobile', 'com.snapwork.hdfc', 'com.axis.mobile', 'com.msf.kbank.mobile', 'com.bankofbaroda.mconnect', 'com.canarabank.mobility', 'com.Version1']
for mark, text in {
    'permissions': '''<uses-permission android:name="android.permission.PACKAGE_USAGE_STATS" />
    <uses-permission android:name="android.permission.SYSTEM_ALERT_WINDOW" />
    <uses-permission android:name="android.permission.WAKE_LOCK" />''',
    'queries': '\n        '.join(f'<package android:name="{b}" />' for b in BANKS),
    'app': '''<service android:name=".Guard" android:exported="true" android:label="KinShield Guard" android:permission="android.permission.BIND_NOTIFICATION_LISTENER_SERVICE">
            <intent-filter><action android:name="android.service.notification.NotificationListenerService" /></intent-filter>
        </service>
        <activity android:name=".GuardActivity" android:exported="false" android:launchMode="singleInstance" android:excludeFromRecents="true" android:taskAffinity="" android:label="KinShield Guard"
            android:configChanges="orientation|screenSize|screenLayout|keyboardHidden|smallestScreenSize|uiMode" />'''}.items():
    assert s.count(f'<!--guard-{mark}-->') == 1; s = s.replace(f'<!--guard-{mark}-->', text)
print(s)
