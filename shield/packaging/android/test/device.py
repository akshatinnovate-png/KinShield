"""Runs the Android app on a real Android system (emulator or phone) and checks what a person would see.
   python3 shield/packaging/android/test/device.py      after build-apk.sh and apps.sh, with one device attached"""
import base64, json, os, re, struct, subprocess, sys, time, zlib
HERE = os.path.dirname(os.path.abspath(__file__)); B = os.path.join(HERE, '../build')
ADB = os.environ.get('ADB', 'adb'); fails = []; SHOP = 'upi://pay?pa=shop@okaxis&pn=Sharma%20Store&am=250.00&cu=INR&tr=ORD991&mc=5411'
def adb(*a, t=120): return subprocess.run([ADB, *a], capture_output=True, text=True, timeout=t, errors='replace').stdout
def sh(c, t=120): return adb('shell', c, t=t)
def nodes():
    sh('rm -f /sdcard/u.xml; uiautomator dump /sdcard/u.xml'); # never an old screen
    x = sh('cat /sdcard/u.xml')
    out = []
    for n in re.findall(r'<node [^>]*>', x):
        t = re.search(r' text="([^"]*)"', n).group(1) or re.search(r'content-desc="([^"]*)"', n).group(1)
        b = list(map(int, re.findall(r'\d+', re.search(r'bounds="([^"]*)"', n).group(1)))); out.append((t.replace('&amp;', '&').replace('&#8217;', '’'), b))
    return out
def see(want, secs=90):
    end = time.time() + secs; seen = ''
    while time.time() < end:
        n = nodes(); seen = ' | '.join(t for t, _ in n if t)
        for t, b in n:
            if re.search(want, t, re.I): return b
        time.sleep(1)
    print('   on screen instead:', seen[:700]); print('PEEK ' + peek())
    said = [l for l in adb('logcat', '-d', '-v', 'time', '-s', 'ActivityManager:I', 'ActivityTaskManager:I', 'PackageManager:I', 'AndroidRuntime:E').splitlines() if 'kinshield' in l or 'anydesk' in l]
    print('   what Android did:\n      ' + '\n      '.join(l[:260] for l in said[-25:])); return None
def find(want, tries=14):  # on the screen, not just on the page
    h = int(re.search(r'x(\d+)', sh('wm size')).group(1))
    for _ in range(tries):
        for t, b in nodes():
            if re.search(want, t, re.I) and b[3] - b[1] > 20 and 150 < (b[1] + b[3]) // 2 < h - 330:
                time.sleep(.6); again = [c for u, c in nodes() if re.search(want, u, re.I) and c[1] == b[1]]  # not while the page is still moving
                if again: return b
        sh(f'input swipe 500 {h * 6 // 10} 500 {h * 35 // 100} 300'); time.sleep(.7)
    print(f'   could not find {want}. The page says:', ' | '.join(f'{t[:40]} {b[1]}-{b[3]}' for t, b in nodes() if t)[:900])
def tap(b): sh(f'input tap {(b[0] + b[2]) // 2} {(b[1] + b[3]) // 2}')
def log(want, secs=40):
    end = time.time() + secs
    while time.time() < end:
        m = re.search(want, adb('logcat', '-d', '-s', 'TESTUPI:I'))
        if m: return m.group(0)
        time.sleep(1)
    return None
def check(name, ok): print(('ok    ' if ok else 'FAIL  ') + name, flush=True); ok or fails.append(name)
def fresh(): sh('am force-stop in.kinshield.app'); sh('am force-stop t.upi'); adb('logcat', '-c')
def link(u): fresh(); sh(f"am start -a android.intent.action.VIEW -d '{u}' in.kinshield.app")
def peek():
    # a small grey picture of the screen, printed in the log, for when words are not enough
    d = subprocess.run([ADB, 'exec-out', 'screencap'], capture_output=True).stdout; w, h = struct.unpack('<II', d[:8]); px = d[len(d) - w * h * 4:]; k = 5
    rows = b''.join(b'\0' + bytes(px[(y * w + x) * 4 + 1] & 0xE0 for x in range(0, w - k, k)) for y in range(0, h - k, k)); W, H = len(range(0, w - k, k)), len(range(0, h - k, k))
    part = lambda t, b: struct.pack('>I', len(b)) + t + b + struct.pack('>I', zlib.crc32(t + b))
    return base64.b64encode(b'\x89PNG\r\n\x1a\n' + part(b'IHDR', struct.pack('>IIBBBBB', W, H, 8, 0, 0, 0, 0)) + part(b'IDAT', zlib.compress(rows, 9)) + part(b'IEND', b'')).decode()
def shot(n): 
    d = subprocess.run([ADB, 'exec-out', 'screencap', '-p'], capture_output=True).stdout; open(os.path.join(B, n + '.png'), 'wb').write(d)
def saved(button, name, pic):
    """Press a save button, say yes in Android's file picker, and bring the file to this computer."""
    sh(f'rm -f /sdcard/Download/{name}*'); tap(button); b = see('^SAVE$', 30); shot(pic); b and tap(b); time.sleep(4)
    f = next((n for n in sh('ls /sdcard/Download/').split() if n.startswith(name)), None); print('   saved', f); out = os.path.join(B, name + '.json')
    return out if f and (adb('pull', '/sdcard/Download/' + f, out) or True) and os.path.exists(out) else None

if __name__ == '__main__':
    sh('uninstall com.anydesk.anydeskandroid'); adb('uninstall', 'com.anydesk.anydeskandroid')
    for f in ('KinShield.apk', 'test/upi.apk'): print(adb('install', '-r', '-g', os.path.join(B, f), t=300).strip()[-60:])
    check('Android gives it no internet', 'android.permission.INTERNET' not in sh('dumpsys package in.kinshield.app'))
    who = sh(f"cmd package query-activities --brief -a android.intent.action.VIEW -c android.intent.category.BROWSABLE -d '{SHOP}'"); check('Android offers it for UPI links', 'in.kinshield.app/.PayActivity' in who and 't.upi' in who)

    fresh(); sh(f"am start -n t.upi/t.Shop --es u '{SHOP}'"); b = see(r'^Pay ₹250 in my UPI app'); shot('1-shop'); check('a shop payment is checked first', b)
    if b:
        tap(b); time.sleep(3); shot('2-choose')
        if not log('opened', 6):
            c = see('TestUPI|Just once', 30); c and tap(c); time.sleep(1); c = not log('opened', 4) and see('Just once', 5); c and tap(c)
        check('the UPI app gets the same link, order number included', SHOP in (log(r'opened \S+') or ''))
        check('the shop hears that it worked', log('shop got -1 Status=SUCCESS&txnRef=ORD991'))
    link('upi://pay?pa=9876500000@ybl&pn=SBI%20Refund%20Desk&am=4999&tn=Cashback%20refund'); ok = see('^DANGER$|matches known scam'); shot('3-refund'); check('a refund trap is stopped', ok)
    link('upi://mandate?pa=movies@okaxis&pn=Movie%20Club&am=99&amrule=MAX&recur=MONTHLY&validityend=31122036'); ok = see('up to ₹99 every month'); shot('4-autopay'); check('autopay is explained', ok)
    # Android closes an app when Google Play services crashes while the app uses its fonts. That happens on the emulator now and then,
    # it is written in Android's log, and only then is a round played again
    died = lambda: re.search(r'Killing \d+:in\.kinshield\.app.*in dying proc com\.google\.android\.gms', adb('logcat', '-d', '-s', 'ActivityManager:I'))
    seen = again = n = 0
    while n < 5:  # five times over
        adb('install', '-r', os.path.join(B, 'test/anydesk.apk')); link(SHOP); ok = see('can see or control this screen.*AnyDesk', 45); shot(f'5-remote-{n + 1}'); gone = not ok and died(); adb('uninstall', 'com.anydesk.anydeskandroid')
        if gone and again < 3: again += 1; print('   Google Play services crashed and took the app with it. Playing this round again.'); continue
        n += 1; seen += bool(ok)
    check(f'a remote-control app installed today is noticed ({seen} of 5)', seen == 5)
    fresh(); sh("am start -a android.intent.action.SEND -t text/plain --es android.intent.extra.TEXT 'Your\\ KYC\\ is\\ pending,\\ update\\ http://sbi-kyc.xyz/a' in.kinshield.app/.MainActivity"); ok = see('^DANGER$|matches known scam'); shot('6-share'); check('a shared message is checked', ok)
    # from a scam message to the dialler, by tapping what the screen says: the whole case agent, in the app
    sh('settings put global animator_duration_scale 0'); fresh(); sh("am start -a android.intent.action.SEND -t text/plain --es android.intent.extra.TEXT 'Your\\ KYC\\ is\\ pending,\\ update\\ http://sbi-kyc.xyz/a' in.kinshield.app/.MainActivity"); see('^DANGER$|matches known scam')
    b = find('^I sent money$'); b and tap(b); asked = 0
    for _ in range(4):
        time.sleep(1.5); n = nodes(); q = [t for t, _ in n if t.endswith('?')]; no = [b for t, b in n if t == 'No']
        if not no: break
        asked += 1; print('   asks:', q[0] if q else ''); tap(no[0])
    check(f'the case asks what it needs ({asked} questions), then says to call 1930', asked == 3 and see('^Call 1930$', 20)); shot('7-case')
    n = nodes(); at = next((i for i, (t, _) in enumerate(n) if t.endswith('told them')), 0); b = [b for t, b in n[:at] if t == 'Call 1930'][-1:]  # the button, not the heading or the plan
    print('   tapping', b); b and tap(b[0]); time.sleep(4); check('and the dialler opens with 1930 in it', see('^1930$', 20) and 'kinshield' not in sh("dumpsys activity activities | grep -m1 -i ResumedActivity"))
    # files are saved through Android's own picker
    check('without Guard there is nothing to prove, and it does not offer to', not any('Sealed a record' in t for t, _ in nodes()))
    fresh(); sh('am start -n in.kinshield.app/.MainActivity'); see('KinShield', 60); b = find('^Your data, and proof$', 25); b and tap(b); time.sleep(2); b = find('^Save a copy$', 20); got = b and saved(b, 'kinshield-data', '8-save')
    check('a copy of the data is really saved', got and len(json.load(open(got, encoding='utf-8'))) > 0)
    crash = [l for l in adb('logcat', '-d', '-b', 'crash').splitlines() if 'kinshield' in l]; check('no crashes', not crash); print('\n'.join(crash[:15]))
    print(f'{len(fails)} failed'); sys.exit(bool(fails))
