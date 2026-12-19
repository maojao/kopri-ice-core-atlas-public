#!/usr/bin/env node
// Rewrites catalog.js in the exact format editor.js produces, so the editor's
// "has the repository changed?" check keeps working after hand edits.
// Usage: node tools/format-catalog.js [path/to/catalog.js]
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const file = path.resolve(process.argv[2] || path.join(__dirname, '..', 'catalog.js'));
const source = fs.readFileSync(file, 'utf8');
const context = { window: {} };
vm.createContext(context);
vm.runInContext(source + '\n;this.__publicData = typeof atlasPublicData === "undefined" ? null : atlasPublicData;', context, { filename: file });

const header = '// Public source catalogue. Keep a publication or archive URL with each record.\n';
const output = header + 'window.atlasCatalog = ' + JSON.stringify(context.window.atlasCatalog, null, 2)
  + ';\n\nconst atlasPublicData = ' + JSON.stringify(context.__publicData, null, 2) + ';\n';

if (output === source) console.log('이미 정리된 형식입니다.');
else { fs.writeFileSync(file, output); console.log('catalog.js 형식을 정리했습니다.'); }
