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
def typing(): return 'mInputShown=true' in sh('dumpsys input_method')
def write(label, text):
    b = find(label); b and tap(b); end = time.time() + 8
    while b and time.time() < end and not typing(): time.sleep(.5)
    sh(f"input text '{text}'"); time.sleep(.7); typing() and sh('input keyevent 4'); time.sleep(1); return bool(b)  # with no keyboard up, Back would leave the app

for f in ('KinShield-Guard.apk', 'test/upi.apk', 'test/chat.apk'): print(adb('install', '-r', '-g', os.path.join(B, f), t=300).strip()[-60:])
check('Android still gives it no internet', 'android.permission.INTERNET' not in sh(f'dumpsys package {PKG}'))
sh('pm set-app-links --package com.whatsapp 2 all; pm set-app-links-user-selection --user 0 --package com.whatsapp true all; pm set-app-links-allowed --user 0 --package com.whatsapp true')

# pair with a relative, through the app. Android's "remove animations" is on: the test tool can only read a screen that keeps still
sh('settings put global animator_duration_scale 0'); print('Android', sh('getprop ro.build.version.release').strip())
# the Back that closes the keyboard can come a moment late and leave the app instead. A person would open it again, so this does too, at most twice, and says so
for go in range(3):
    if go: print(f'   the test left the app while typing. Opening it again ({go})'); sh(f'am force-stop {PKG}')
    sh(f'am start -n {PKG}/.MainActivity'); see('KinShield', 60); time.sleep(3); shot('g1-app'); b = see('^Family$', 60); b and tap(b); time.sleep(3)
    ok = write('^Your name', 'Asha') and write("^Checker.s name", 'Rohan'); shot('g2-pair'); b = ok and find('Send invitation on WhatsApp')
    if b: break
b and tap(b); inv = sent(); check('the invitation goes out through WhatsApp', inv)
if inv:
    sh(f"am start -a android.intent.action.SEND -t text/plain --es android.intent.extra.TEXT '{rohan('accept', inv)}' {PKG}/.MainActivity"); check('a family link shared from WhatsApp pairs the phones', see('Rohan is now your family checker', 40)); shot('g3-paired')

# the three switches, as a person would turn them on
sh(f'cmd notification allow_listener {PKG}/{PKG}.Guard; appops set {PKG} GET_USAGE_STATS allow; appops set {PKG} SYSTEM_ALERT_WINDOW allow'); time.sleep(4)
check('Android runs Guard', 'Guard' in sh('dumpsys notification | grep -A12 "Live notification listeners"')); adb('logcat', '-c')

chat('msg', 'Maa', 'Beta, please send 500 to the milkman'); pay(); time.sleep(4); ok = see('TestUPI home', 10); shot('g4-ordinary')
check('an ordinary message changes nothing, and Guard does not even look', ok and 'payment app opened' not in adb('logcat', '-d', '-s', 'KSGUARD:I'))

# the scam bulletin: a poster's link shared to the app, one question about trusting it, and then a newer bulletin that Rohan forwards. It names a script the checker finds nothing wrong with
SOC = '+91 93333 12345'; home(); sh(f"am start -a android.intent.action.SEND -t text/plain --es android.intent.extra.TEXT '{rohan('bulletin', '')}' {PKG}/.MainActivity"); ok = see('Listen to this group of banks', 40); b = find('^Yes, listen$', 10); shot('g19-poster'); b and tap(b); time.sleep(2); check('a bulletin from a poster is taken only after the owner says yes', ok and find('^Stop listening$', 15))
home(); chat('msg', SOC, 'Hi, Suresh from society office here. Plumber is changing old water meters in every flat this week, kindly give your share for new meter on this number before he comes tomorrow'); pay(); time.sleep(4); check('a message with nothing wrong in it, before any victim has reported it: nothing happens', see('TestUPI home', 10) and not any('Is this payment' in t for t, _ in nodes()))
home(); chat('msg', 'Rohan', 'From my bank ' + rohan('bulletin', 'Hello, I am Rakesh from the society office. The plumber is changing the old water meters in every flat this week. Kindly give your share for the new meter on this number before he comes to your floor')); pay(); ok = see('three people at different banks', 40); shot('g20-bulletin'); print('PEEK bulletin ' + peek()); check('a forwarded bulletin, read from the notification: the script that came earlier is now met with a question', ok)
b = see('No, this is my own idea', 10); time.sleep(1); b and tap(b); time.sleep(3)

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

# the Decoy: switched on in the app, it answers a new scammer by itself through the notification's own reply button
CROOK = '+91 95555 12345'
def said(who, secs=100):
    end = time.time() + secs
    while time.time() < end:
        m = [l.split(f'said to {who}: ', 1)[1].strip() for l in adb('logcat', '-d', '-s', 'TESTCHAT:I').splitlines() if f'said to {who}: ' in l]
        if m: adb('logcat', '-c'); return m
        time.sleep(1)
    return []
chat('hang'); adb('logcat', '-c'); chat('msg', CROOK, 'This is CBI. You are under digital arrest. Do not tell anyone.'); check('the Decoy says nothing while it is switched off', not said(CROOK, 45))
sh(f'am start -n {PKG}/.MainActivity'); time.sleep(3); b = see('^Family$', 60); b and tap(b); time.sleep(2); b = find('^Switch it on$', 25); b and tap(b); time.sleep(2); b = find('I understand, switch it on', 10); shot('g15-decoy-ask'); b and tap(b); time.sleep(2); check('the Decoy can be switched on, after saying what it risks', b and find('^Switch it off$', 10)); home(); adb('logcat', '-c')
chat('msg', CROOK, 'This is CBI. A case is registered on your Aadhaar. You are under digital arrest.'); one = said(CROOK); print('   it answered:', one); check('it answers a scam message from a stranger by itself, once', len(one) == 1)
chat('msg', CROOK, 'You must pay 49000. Send to cbi.verify@okaxis now'); two = said(CROOK); print('   it answered:', two); check('it goes on answering, never the same, and never with a number, a link or an address', len(two) == 1 and two != one and not re.search(r'[\d@/]', ''.join(one + two)))
chat('msg', 'Maa', 'This is CBI. You are under digital arrest. Pay now'); check('it never answers someone in the contacts', not said('Maa', 50))
sh(f'am start -n {PKG}/.MainActivity'); time.sleep(3); b = find('cbi.verify@okaxis', 25); shot('g16-decoy'); check('the app shows the account the scammer gave away', b)
home(); chat('msg', CROOK, 'Your son has been arrested, he is with us'); ok = see('Call your relative first', 40); shot('g17-people'); check('a threat about a relative stops it, and tells the owner to call them', ok); check('and it does not answer that', not said(CROOK, 45))

# hang up, and what the app itself remembers
chat('hang'); sh(f'am start -n {PKG}/.MainActivity'); time.sleep(3); b = see('^Family$', 60); b and tap(b); time.sleep(2); ok = find('Rohan said yes', 34); shot('g9-log'); check('the app shows what Guard noticed', ok)
# same script, new number: Rohan was cheated by "a friend with a new number". The scam checker finds nothing wrong with that message. Only its print crosses, and the next number that says it is known before it speaks
AGAIN = '+91 94444 12345'; home(); chat('msg', 'Rohan', 'I was cheated. ' + rohan('script', 'Namaste ji, main Suresh bol raha hun, pehchana? Mummy ke hospital ka bill bharna hai, dost ka naya number hai, thoda madad kar do, shaam tak lauta dunga'))
chat('msg', AGAIN, 'Pranam ji, main Ramesh bol raha hun, pehchana? Mummy ke hospital ka bill bharna hai aaj hi, dost ka naya number hai, thodi madad kar do, kal tak lauta dunga'); time.sleep(4)
chat('ring', AGAIN); ok = see('same script as the scammer Rohan warned you about', 40); shot('g18-script'); print('PEEK script ' + peek()); check('a new number with a script the family warned about is known when it rings', ok); b = find('^OK$', 3); time.sleep(1); b and tap(b); chat('hang')
sh(f"am start -a android.intent.action.VIEW -d 'upi://pay?pa=rbi.verify@ybl&pn=RBI&am=98000&cu=INR' {PKG}/.PayActivity"); ok = see('stranger|told|message|scam|DANGER', 30); shot('g10-payee'); check('the payee from the scam message is recognised when a payment link names it', ok)
# cheated after all: the case seals what Guard noticed, and the file saved by Android is checked on this computer, not by the app
sh(f"am force-stop {PKG}"); sh(f"am start -a android.intent.action.SEND -t text/plain --es android.intent.extra.TEXT 'Your\\ KYC\\ is\\ pending,\\ update\\ http://sbi-kyc.xyz/a' {PKG}/.MainActivity"); see('^DANGER$|matches known scam', 60)
b = find('^I sent money$'); b and tap(b); time.sleep(3); b = find('^See what it shows$|confirmed it. See it$', 25); b and tap(b); ok = see('unchanged since it was sealed', 30); shot('g13-proof'); check('the case seals what Guard noticed', ok)
b = find('^Save the file$', 20); got = b and saved(b, 'kinshield-record', 'g14-save')
r = json.loads(subprocess.run(['node', '-e', "require(process.argv[1]).verify(JSON.parse(require('fs').readFileSync(process.argv[2],'utf8'))).then(r=>console.log(JSON.stringify(r)))", os.path.join(HERE, '../../../js/record-core.js'), got], capture_output=True, text=True).stdout or '{}') if got else {}
print('   the Decoy got:', [g['v'] for g in r.get('got', [])]); check('what the Decoy got is sealed in the file', any(g['v'] == 'cbi.verify@okaxis' for g in r.get('got', [])))
check('the script is sealed as a print, without its words', any(s['who'] == AGAIN for s in r.get('scripts', [])) and 'hospital' not in open(got).read())
print('   the file says:', r.get('ok'), r.get('strength'), [s['k'] for s in r.get('signs', [])], [a['yes'] for a in r.get('answers', [])], [d['k'] for d in r.get('doubts', [])])
check('the saved file is whole, and shows the scam message, the long call and the relative’s signed answer', r.get('ok') and {'msg', 'call', 'stopped'} <= {s['k'] for s in r['signs']} and r['answers'])
crash = [l for l in adb('logcat', '-d', '-b', 'crash').splitlines() if 'kinshield' in l]; check('no crashes', not crash); print('\n'.join(crash[:20]))
if fails: print('\n'.join(adb('logcat', '-d', '-s', 'KSGUARD', 'chromium', 'AndroidRuntime:E').splitlines()[-40:]))
kin.kill(); print(f'{len(fails)} failed'); sys.exit(bool(fails))
