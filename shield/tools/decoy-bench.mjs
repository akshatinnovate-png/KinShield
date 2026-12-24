// How well does the Decoy plan? Pretend scammers, written by us, with their own rules: they do not follow the numbers the Decoy plans with.
// node shield/tools/decoy-bench.mjs [chats] [seed]     This compares plans with each other. It says nothing about how real scammers behave.
import { createRequire } from 'node:module'; import { pathToFileURL } from 'node:url'; const D = createRequire(import.meta.url)('../js/decoy-core.js'), MIN = 6e4;
const gen = seed => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const T = {
  open: { en: ['This is CBI. A case is registered on your Aadhaar. You are under digital arrest.', 'Dear customer your electricity will be disconnected tonight.', 'Your parcel is caught in customs with illegal items.', 'Your bank KYC is expired, account will be blocked today.'], hi: ['आपका बिजली कनेक्शन आज रात कट जाएगा।', 'मैं सीबीआई से बोल रहा हूँ। आपके आधार पर केस दर्ज है।'], hg: ['Aapka parcel customs mein pakda gaya hai.', 'Aapka bank account aaj block ho jayega, KYC pending hai.'] },
  want: { en: ['You have to pay 49,000 for verification.', 'Pay Rs 1250 immediately or it will be cut.', 'Transfer the amount, it is refundable.'], hi: ['जाँच के लिए 49,000 रुपये भेजने होंगे।', 'तुरंत 1250 रुपये जमा कीजिए।'], hg: ['Verification ke liye 49000 bhejna hoga.', 'Turant payment karo.'] },
  give: { en: ['Send to {} now', 'Use this: {}', 'Pay on {} and tell me'], hi: ['{} पर भेजिए', 'यह लीजिए {} जल्दी भेजिए'], hg: ['{} par bhejo abhi', 'Yeh lo {} jaldi karo'] },
  acc: { en: ['Account number {} IFSC SBIN0001234', 'A/c {} ifsc HDFC0000123 send fast'], hi: ['खाता नंबर {} IFSC SBIN0001234'], hg: ['Account {} IFSC SBIN0001234 mein bhejo'] },
  push: { en: ['Why so much delay? Do it fast', 'Send screenshot', 'Have you sent?', 'Police will come to your house'], hi: ['जल्दी कीजिए', 'स्क्रीनशॉट भेजो', 'पुलिस आ जाएगी'], hg: ['Jaldi karo', 'Ho gaya kya', 'Warna police aayegi'] },
  same: { en: ['Same ID is working, try again', 'There is no other, use the same one'], hi: ['वही आईडी सही है, फिर कोशिश कीजिए'], hg: ['Wahi ID sahi hai, dobara try karo'] },
  odd: { en: ['Tell me the OTP that came', 'Install AnyDesk from Play Store', 'Pick up the video call', 'What is your Aadhaar number?'], hi: ['ओटीपी बताइए', 'वीडियो कॉल उठाइए'], hg: ['OTP batao', 'Video call uthao'] },
  smell: { en: ['Are you a bot?', 'You are wasting my time', 'Stop this drama'], hi: ['झूठ मत बोलो', 'यह नाटक बंद करो'], hg: ['Pagal bana rahe ho kya, natak band karo', 'Time waste mat karo'] },
};
/** One pretend scammer. Greed, patience, trust and the number of accounts are drawn at random, over a wide range. */
function scammer(r) {
  const lang = r() < .5 ? 'en' : r() < .5 ? 'hi' : 'hg', has = 1 + Math.floor(r() * 4), kind = Math.floor(r() * 4), S = { trust: .3 + r() * .6, patience: 5 + r() * 25, eager: r(), spare: r(), talk: Math.floor(r() * 3) }, given = []; let step = 0, asked = false, last = '';
  const say = (k, v) => { const l = T[k][lang]; return l[Math.floor(r() * l.length)].replace('{}', v); }, n = () => String(Math.floor(r() * 9e13) + 1e13);
  const give = bank => { if (given.length >= has) return say('same'); const v = bank ? n() : ['rbi.verify', 'pay.help', 'kyc-desk', 'officer', 'bill.pay'][Math.floor(r() * 5)] + Math.floor(r() * 9000) + '@' + ['ybl', 'okaxis', 'paytm', 'ibl'][Math.floor(r() * 4)]; given.push(v); return say(bank ? 'acc' : 'give', v); };
  return { given, start: () => say('open'), reply(aim) {
    step++; S.patience -= aim === 'slow' ? 1.6 : aim === 'nearly' ? .7 : 1; S.trust += { worry: .05, who: -.09, where: .04, other: -.08 - .06 * given.length, bank: -.04, slow: -.03, nearly: .05, calm: .07 }[aim] + (aim === last ? -.08 : 0) + (r() - .5) * .16; last = aim; S.trust = Math.min(1, S.trust);
    if (S.patience < 0 || S.trust < 0) return null; // blocked, or gave up
    if (S.trust < .3 && r() < .7) return say('smell'); if (step <= S.talk) return r() < .6 ? say('push') : say('odd');
    if (!given.length && (aim === 'where' || aim === 'bank' || r() < S.eager * .5)) return give(aim === 'bank' && kind); if (!asked) { asked = true; return say('want'); }
    if ((aim === 'other' || aim === 'bank') && r() < S.spare * S.trust * 1.3) return give(aim === 'bank'); if (aim === 'other' && r() < .5) return say('same');
    return r() < .15 ? say('odd') : r() < .25 ? say('want') : say('push'); } };
}
const pickAt = r => a => a[Math.floor(r() * a.length)], ORDER = ['worry', 'where', 'nearly', 'other', 'slow', 'bank', 'calm', 'who'];
export const PLANS = { decoy: () => 2, 'one move ahead': () => 1, 'fixed order': () => (a, c) => { for (let i = 0; i < 8; i++) { const x = ORDER[(c.turns + i) % 8]; if (a.includes(x)) return x; } return a[0]; }, 'always ask': () => a => ['where', 'other', 'bank'].find(x => a.includes(x)) || a[0], random: r => pickAt(r) };
export function run(plan, chats = 1000, seed = 1) {
  let any = 0, all = 0, two = 0, msgs = 0, mins = 0, missed = 0, extra = 0;
  for (let i = 0; i < chats; i++) {
    const s = scammer(gen(seed * 100003 + i)), p = PLANS[plan](gen(seed * 7919 + i)); let t = 0, c = D.blank('x', t, seed * 31 + i), m = s.start();
    while (m !== null) { c = D.hear(c, m, t); const o = D.next(c, t, p); c = o.chat; if (o.end) break; if (!D.mine(o.say)) throw new Error('said something of its own: ' + o.say); t += o.wait; m = s.reply(o.aim); t += 25e3; if (m !== null) msgs++; }
    const got = c.got.filter(g => D.PAYEE.has(g.f)).map(g => g.v); all += got.length; any += got.length > 0; two += got.length > 1; mins += t / MIN; missed += s.given.filter(g => !got.includes(g)).length; extra += got.filter(g => !s.given.includes(g)).length;
  }
  return { plan, any: any / chats, two: two / chats, accounts: all / chats, messages: msgs / chats, minutes: mins / chats, missed, extra };
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) for (const p of process.argv[4] ? [process.argv[4]] : Object.keys(PLANS)) { const r = run(p, +process.argv[2] || 300, +process.argv[3] || 1); console.log(p.padEnd(15), `an account ${(r.any * 100).toFixed(0)}%  two or more ${(r.two * 100).toFixed(0)}%  accounts ${r.accounts.toFixed(2)}  messages ${r.messages.toFixed(1)}  minutes ${r.minutes.toFixed(1)}  misread ${r.missed}+${r.extra}`); }
