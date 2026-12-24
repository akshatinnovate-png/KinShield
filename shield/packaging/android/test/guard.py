"""KinShield Guard on a real Android system: real notifications, a payment app opened from its icon, a relative paired through the
   app's own screens, and signed answers.    python3 shield/packaging/android/test/guard.py   after GUARD=1 build-apk.sh and apps.sh"""
import json, os, re, subprocess, sys, time
from device import B, HERE, adb, check, fails, find, nodes, peek, saved, see, sh, shot, tap
PKG, NUM = 'in.kinshield.app', '+91 98123 45670'
SCAM = 'This is CBI. A case is registered on your Aadhaar. You are under digital arrest. Transfer Rs 98,000 to rbi.verify@ybl for verification and tell nobody.'
kin = subprocess.Popen(['node', os.path.join(HERE, 'relative.cjs')], stdin=subprocess.PIPE, stdout=subprocess.PIPE, text=True)
def rohan(do, link): kin.stdin.write(json.dumps({'do': do, 'link': link}) + '\n'); kin.stdin.flush(); return json.loads(kin.stdout.readline())
def chat(do, who='', text='', mins=0): sh(f"am start -n com.whatsapp/c.Chat --es do {do} --es who '{who}' --es text '{text}' --ei mins {mins}"); time.sleep(3)
def home(): sh('input keyevent 3'); time.sleep(1)
def pay(): home(); sh('am start -n t.upi/t.Home'); time.sleep(2)
def sent(secs=30):
    end = time.time() + secs
    while time.time() < end:
        m = re.findall(r'to (https://wa\.me/\S+)', adb('logcat', '-d', '-s', 'TESTCHAT:I'))
        if m: adb('logcat', '-c'); return m[-1]
        time.sleep(1)
def write(label, text):
    b = find(label); b and tap(b); time.sleep(1.5); sh(f"input text '{text}'"); time.sleep(.7); sh('input keyevent 4'); time.sleep(1); return bool(b)

for f in ('KinShield-Guard.apk', 'test/upi.apk', 'test/chat.apk'): print(adb('install', '-r', '-g', os.path.join(B, f), t=300).strip()[-60:])
check('Android still gives it no internet', 'android.permission.INTERNET' not in sh(f'dumpsys package {PKG}'))
sh('pm set-app-links --package com.whatsapp 2 all; pm set-app-links-user-selection --user 0 --package com.whatsapp true all; pm set-app-links-allowed --user 0 --package com.whatsapp true')

# pair with a relative, through the app. Android's "remove animations" is on: the test tool can only read a screen that keeps still
sh('settings put global animator_duration_scale 0'); print('Android', sh('getprop ro.build.version.release').strip())
sh(f'am start -n {PKG}/.MainActivity'); ok = see('KinShield', 60); time.sleep(3); shot('g1-app'); b = see('^Family$', 60); b and tap(b); time.sleep(3)
ok = write('^Your name', 'Asha') and write("^Checker.s name", 'Rohan'); shot('g2-pair'); b = ok and find('Send invitation on WhatsApp'); b and tap(b)
inv = sent(); check('the invitation goes out through WhatsApp', inv)
if inv:
    sh(f"am start -a android.intent.action.SEND -t text/plain --es android.intent.extra.TEXT '{rohan('accept', inv)}' {PKG}/.MainActivity"); check('a family link shared from WhatsApp pairs the phones', see('Rohan is now your family checker', 40)); shot('g3-paired')

# the three switches, as a person would turn them on
sh(f'cmd notification allow_listener {PKG}/{PKG}.Guard; appops set {PKG} GET_USAGE_STATS allow; appops set {PKG} SYSTEM_ALERT_WINDOW allow'); time.sleep(4)
check('Android runs Guard', 'Guard' in sh('dumpsys notification | grep -A12 "Live notification listeners"')); adb('logcat', '-c')

chat('msg', 'Maa', 'Beta, please send 500 to the milkman'); pay(); time.sleep(4); ok = see('TestUPI home', 10); shot('g4-ordinary')
check('an ordinary message changes nothing, and Guard does not even look', ok and 'payment app opened' not in adb('logcat', '-d', '-s', 'KSGUARD:I'))

home(); chat('msg', NUM, SCAM); pay(); ok = see('Is this payment because of this message', 40); shot('g5-ask'); print('PEEK ask ' + peek()); check('after a scam message, a payment app opened from its icon is met with a question', ok)
b = see('No, this is my own idea', 10); time.sleep(1); b and tap(b); time.sleep(3); check('answering lets the owner in', see('TestUPI home', 15))

chat('call', NUM, '', 12); sh('am start -n t.upi/t.Home'); ok = see('Hang up first', 40); shot('g6-stop'); check('twelve minutes of video with a stranger: stopped', ok)
sh('input keyevent 4'); time.sleep(2); ok = not any('TestUPI home' in t for t, _ in nodes()); check('the back button does not lead into the payment app', ok)
n = 0
for _ in range(5): pay(); n += bool(see('Hang up first', 20)); time.sleep(1)
check(f'opening it again meets the same stop, in words a screen reader can read ({n} of 5)', n == 5)
b = see('Ask Rohan to check', 10); time.sleep(1); b and tap(b); req = sent(); check('the relative is asked through WhatsApp', req)
if req:
    a = rohan('answer', req); print('   the relative sees:', a if isinstance(a, str) else a['val'])
    chat('msg', 'Rohan', a['forged']); pay(); ok = see('Hang up first', 30); shot('g7-forged'); check('a forged yes does not open it', ok)
    chat('msg', 'Rohan', a['yes']); pay(); time.sleep(3); ok = see('TestUPI home', 20); shot('g8-yes'); check('the relative’s signed yes opens it, straight from the notification', ok)

# a family alarm: Rohan was cheated by another number. His signed warning arrives in WhatsApp, nobody opens it, and that number's first call is stopped at once
BAD = '+91 97777 12345'; chat('hang'); chat('msg', 'Rohan', 'This man cheated me. ' + rohan('alarm', BAD));
chat('ring', BAD); ok = see('Let it ring, and don.t call back', 40); shot('g12-ring'); print('PEEK ring ' + peek()); check('it rings: Guard says not to answer, before a word is spoken', ok)
b = find('^OK$', 3); time.sleep(1); b and tap(b); chat('hang'); chat('ring', '+91 90000 11111'); time.sleep(4); check('any other stranger may ring', not any('Don’t answer' in t for t, _ in nodes())); chat('hang')
chat('call', BAD, '', 0); pay(); ok = see('Rohan warned you about this scammer', 40); shot('g11-alarm'); print('PEEK alarm ' + peek())
check('a relative’s signed warning, read from the notification: the first call from that scammer is stopped at once', ok)

# hang up, and what the app itself remembers
chat('hang'); sh(f'am start -n {PKG}/.MainActivity'); time.sleep(3); b = see('^Family$', 60); b and tap(b); time.sleep(2); ok = find('Rohan said yes', 20); shot('g9-log'); check('the app shows what Guard noticed', ok)
sh(f"am start -a android.intent.action.VIEW -d 'upi://pay?pa=rbi.verify@ybl&pn=RBI&am=98000&cu=INR' {PKG}/.PayActivity"); ok = see('stranger|told|message|scam|DANGER', 30); shot('g10-payee'); check('the payee from the scam message is recognised when a payment link names it', ok)
# cheated after all: the case seals what Guard noticed, and the file saved by Android is checked on this computer, not by the app
sh(f"am force-stop {PKG}"); sh(f"am start -a android.intent.action.SEND -t text/plain --es android.intent.extra.TEXT 'Your\\ KYC\\ is\\ pending,\\ update\\ http://sbi-kyc.xyz/a' {PKG}/.MainActivity"); see('^DANGER$|matches known scam', 60)
b = find('^I sent money$'); b and tap(b); time.sleep(3); b = find('^See what it shows$|confirmed it. See it$', 25); b and tap(b); ok = see('unchanged since it was sealed', 30); shot('g13-proof'); check('the case seals what Guard noticed', ok)
b = find('^Save the file$', 20); got = b and saved(b, 'kinshield-record', 'g14-save')
r = json.loads(subprocess.run(['node', '-e', "require(process.argv[1]).verify(JSON.parse(require('fs').readFileSync(process.argv[2],'utf8'))).then(r=>console.log(JSON.stringify(r)))", os.path.join(HERE, '../../../js/record-core.js'), got], capture_output=True, text=True).stdout or '{}') if got else {}
print('   the file says:', r.get('ok'), r.get('strength'), [s['k'] for s in r.get('signs', [])], [a['yes'] for a in r.get('answers', [])], [d['k'] for d in r.get('doubts', [])])
check('the saved file is whole, and shows the scam message, the long call and the relative’s signed answer', r.get('ok') and {'msg', 'call', 'stopped'} <= {s['k'] for s in r['signs']} and r['answers'])
crash = [l for l in adb('logcat', '-d', '-b', 'crash').splitlines() if 'kinshield' in l]; check('no crashes', not crash); print('\n'.join(crash[:20]))
if fails: print('\n'.join(adb('logcat', '-d', '-s', 'KSGUARD', 'chromium', 'AndroidRuntime:E').splitlines()[-40:]))
kin.kill(); print(f'{len(fails)} failed'); sys.exit(bool(fails))
