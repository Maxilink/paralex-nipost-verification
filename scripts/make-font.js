'use strict';
// Usage: npm run font -- path/to/Nunito-Regular.ttf path/to/Nunito-Bold.ttf
// Writes lib/nunito.js so the Nunito font is bundled with the certificate code.
const fs = require('fs');
const path = require('path');
const [reg, bold] = process.argv.slice(2);
for (const f of [reg, bold]) {
  if (!f || !fs.existsSync(f)) { console.error('Usage: npm run font -- Nunito-Regular.ttf Nunito-Bold.ttf'); process.exit(1); }
}
const b64 = (f) => fs.readFileSync(f).toString('base64');
fs.writeFileSync(path.join(__dirname, '..', 'lib', 'nunito.js'),
  "'use strict';\nmodule.exports = {\n  regular: '" + b64(reg) + "',\n  bold: '" + b64(bold) + "'\n};\n");
console.log('Nunito saved to lib/nunito.js');
