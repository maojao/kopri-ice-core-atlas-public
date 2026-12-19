#!/usr/bin/env node
// Checks catalog.js with validate.js. Exits with status 1 when there are errors.
// Usage: node tools/check-catalog.js [path/to/catalog.js]
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');
const validate = require('../validate.js');

const file = path.resolve(process.argv[2] || path.join(__dirname, '..', 'catalog.js'));
const source = fs.readFileSync(file, 'utf8');
const context = { window: {} };
vm.createContext(context);
vm.runInContext(source + '\n;this.__publicData = typeof atlasPublicData === "undefined" ? null : atlasPublicData;', context, { filename: file });

const catalog = context.window.atlasCatalog;
const { errors, warnings } = validate(catalog, context.__publicData);

// The browser editor compares a blob hash of its re-serialised copy with the file on GitHub,
// so the file must stay exactly in the format editor.js writes.
const header = '// Public source catalogue. Keep a publication or archive URL with each record.\n';
const expected = header + 'window.atlasCatalog = ' + JSON.stringify(catalog, null, 2)
  + ';\n\nconst atlasPublicData = ' + JSON.stringify(context.__publicData, null, 2) + ';\n';
if (expected !== source) {
  errors.push({ where: 'catalog.js', message: '편집 화면(editor.js)이 쓰는 형식과 다릅니다. node tools/format-catalog.js 로 정리해 주세요.' });
}

const counts = {
  sites: catalog.cores.length,
  samples: catalog.cores.reduce((n, s) => n + (s.samples || []).length, 0),
  datasets: (catalog.datasets || []).length,
  papers: (catalog.papers || []).length
};
const line = (item) => '- ' + item.where + ': ' + item.message;

console.log('catalog: 지점 ' + counts.sites + ' · 시료 ' + counts.samples + ' · 분석자료 ' + counts.datasets + ' · 연구성과 ' + counts.papers);
console.log('오류 ' + errors.length + '건 · 확인 필요 ' + warnings.length + '건');
if (errors.length) console.log('\n[오류]\n' + errors.map(line).join('\n'));
if (warnings.length) console.log('\n[확인 필요]\n' + warnings.map(line).join('\n'));

if (process.env.GITHUB_STEP_SUMMARY) {
  const summary = ['## 자료 목록 점검', '',
    '지점 ' + counts.sites + ' · 시료 ' + counts.samples + ' · 분석자료 ' + counts.datasets + ' · 연구성과 ' + counts.papers, '',
    '**오류 ' + errors.length + '건 · 확인 필요 ' + warnings.length + '건**', ''];
  if (errors.length) summary.push('### 오류', ...errors.map(line), '');
  if (warnings.length) summary.push('### 확인 필요', ...warnings.map(line), '');
  fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, summary.join('\n') + '\n');
}
if (process.env.GITHUB_ACTIONS) {
  const esc = (s) => String(s).replace(/%/g, '%25').replace(/\r/g, '%0D').replace(/\n/g, '%0A');
  for (const e of errors) console.log('::error file=catalog.js,title=' + esc(e.where) + '::' + esc(e.message));
  for (const w of warnings) console.log('::warning file=catalog.js,title=' + esc(w.where) + '::' + esc(w.message));
}

process.exit(errors.length ? 1 : 0);
