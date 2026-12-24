// Prints of the same messages from the phone's program. stdin: a JSON list of texts.
const P = require('../../shield/js/print-core.js'); let s = ''; process.stdin.on('data', d => { s += d; }).on('end', () => console.log(JSON.stringify(JSON.parse(s).map(t => [P.words(t), P.make(t)]))));
