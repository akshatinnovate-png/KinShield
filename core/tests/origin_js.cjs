// Runs the phone's own Origin Check on payments read from stdin, for the parity test.
const O = require('../../shield/js/origin-core.js');
const cases = process.argv[2] === 'cases' ? require('../../shield/js/origin-cases.js') : JSON.parse(require('fs').readFileSync(0, 'utf8'));
const list = Array.isArray(cases) ? cases : cases.cases;
console.log(JSON.stringify(list.map(c => ({ c, r: O.check(c) }))));
