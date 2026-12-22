const G = require('../../shield/js/grounded-core.js');
console.log(JSON.stringify(JSON.parse(require('fs').readFileSync(0, 'utf8')).map(([s, e]) => ({ f: G.facts(s), r: G.check(s, e), d: G.check(s, e, ['inr:4800000']) }))));
