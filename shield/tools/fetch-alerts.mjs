// Builds data/alerts.json: the latest scam & cyber-fraud news headlines for India.
// Run by the Pages workflow every 6 hours. Usage: node tools/fetch-alerts.mjs [outFile]
import { writeFileSync, mkdirSync, readFileSync, existsSync } from 'node:fs';
import { dirname } from 'node:path';

const OUT = process.argv[2] || 'data/alerts.json';
const QUERIES = [
  ['digital arrest scam', 'en'], ['UPI fraud', 'en'], ['cyber fraud India', 'en'], ['KYC fraud SMS', 'en'],
  ['online job task scam', 'en'], ['investment trading scam India', 'en'], ['साइबर ठगी', 'hi'], ['डिजिटल अरेस्ट', 'hi']
];
const TYPES = [
  ['arrest', /digital arrest|डिजिटल अरेस्ट|cbi|customs|narcotics|police officer|fake (?:nia|ed|cbi|ips|ias)|\bnia\b|सीबीआई|गिरफ्तार/i], ['qr', /upi|qr code|gpay|phonepe|paytm|यूपीआई|क्यूआर/i],
  ['kyc', /kyc|bank account|pan card|aadhaar|केवाईसी|बैंक खात|आधार/i], ['job', /job|task|part[- ]time|work from home|नौकरी|टास्क/i],
  ['invest', /invest|trading|stock|crypto|ipo|निवेश|ट्रेडिंग|शेयर/i], ['otp', /otp|anydesk|screen share|remote|ओटीपी|लिंक|हैक|apk/i], ['family', /voice clon|deepfake|relative|son|daughter/i],
  ['lottery', /lottery|prize|kbc|lucky draw|लॉटरी|इनाम/i], ['loan', /loan app|लोन/i], ['shop', /shopping|delivery|courier|parcel/i]
];
const dec = s => s.replace(/<!\[CDATA\[|\]\]>/g, '').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').trim();
const tag = (x, t) => { const m = x.match(new RegExp(`<${t}[^>]*>([\\s\\S]*?)</${t}>`)); return m ? dec(m[1]) : ''; };

async function query(q, lang) {
  const url = `https://news.google.com/rss/search?q=${encodeURIComponent(q + ' when:14d')}&hl=${lang === 'hi' ? 'hi' : 'en-IN'}&gl=IN&ceid=IN:${lang === 'hi' ? 'hi' : 'en'}`;
  const r = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0 (RakshakAlertsBot)' } });
  if (!r.ok) throw new Error(q + ' HTTP ' + r.status);
  const xml = await r.text();
  return [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].map(m => {
    const it = m[1]; let title = tag(it, 'title'); const source = tag(it, 'source');
    if (source && title.endsWith(' - ' + source)) title = title.slice(0, -(source.length + 3));
    const type = (TYPES.find(([, re]) => re.test(title)) || ['other'])[0];
    return { title, link: tag(it, 'link'), source, date: new Date(tag(it, 'pubDate')).toISOString(), lang, type };
  });
}

const all = [];
for (const [q, lang] of QUERIES) {
  try { all.push(...await query(q, lang)); } catch (e) { console.warn('skip', e.message); }
}
const seen = new Set(), cutoff = Date.now() - 21 * 864e5;
const RELEVANT = /scam|fraud|cyber|duped|cheat|con(?:ned|man)|digital arrest|phishing|hack|ठग|फ्रॉड|फर्जी|साइबर|धोखा/i, FOREIGN = /\b(?:NYC|New York|U.S.|US|UK|Australia|Canada|Singapore)\b/;
const pool = all.filter(a => a.title && a.link && Date.parse(a.date) > cutoff && RELEVANT.test(a.title) && !FOREIGN.test(a.title))
  .filter(a => { const k = a.title.toLowerCase().replace(/[^a-z0-9ऀ-ॿ]/g, '').slice(0, 60); if (seen.has(k)) return false; seen.add(k); return true; })
  .sort((a, b) => Date.parse(b.date) - Date.parse(a.date));
const items = ['en', 'hi'].flatMap(l => pool.filter(a => a.lang === l).slice(0, 22)).sort((a, b) => Date.parse(b.date) - Date.parse(a.date));

if (!items.length) {
  console.warn('no alerts fetched; keeping previous file');
  if (!existsSync(OUT) && existsSync('data/alerts.json')) { mkdirSync(dirname(OUT), { recursive: true }); writeFileSync(OUT, readFileSync('data/alerts.json')); }
  process.exit(0);
}
mkdirSync(dirname(OUT), { recursive: true });
writeFileSync(OUT, JSON.stringify({ updated: new Date().toISOString(), count: items.length, items }, null, 1));
console.log('wrote', items.length, 'alerts to', OUT);
