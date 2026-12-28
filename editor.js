'use strict';

const baseline = structuredClone(window.atlasCatalog);
const catalog = structuredClone(baseline);
const changes = new Map();
const $ = (id) => document.getElementById(id);
const selectors = {site: $('editor-site'), kind: $('editor-kind'), record: $('editor-record')};
const fields = $('editor-fields');
const form = $('editor-form');
const sourceRoot = 'https://api.github.com/repos/maojao/kopri-ice-core-atlas-public/contents/catalog.js?ref=main';
const catalogueHeader = '// Public source catalogue. Keep a publication or archive URL with each record.\n';
let draftDownloaded = false;

const types = {
  site: [
    ['name','지점 이름','text',true], ['code','코어 코드'],
    ['region','지역 이름','text',true], ['group','지도 구역','select',true,[['victoria','Victoria Land'],['west','Amundsen Sea'],['east','Vostok'],['all','남극 전체']]],
    ['class','코어 유형','select',true,[['firn','적설 코어'],['blue','블루아이스']]],
    ['season','채취 시즌'], ['lat','위도 (남위는 음수)','number',true], ['lon','경도 (서경은 음수)','number',true],
    ['coordinateSource.label','좌표 출처명','text',true], ['coordinateSource.url','좌표 출처 URL','url',true],
    ['depth','코어 길이 (m)'], ['elevation','고도 (m)'], ['chronology','기록 연대'], ['chronologyUnit','연대 단위'],
    ['depthSource.url','길이 출처 URL','url'], ['chronologySource.url','연대 출처 URL','url'],
    ['drillDates','시추 기간'], ['fieldTeam','현장 참여'], ['summary','지점 요약','textarea',true]
  ],
  sample: [
    ['name','시료 이름','text',true], ['kind','시료 유형','text',true], ['season','채취 시즌'],
    ['drillDate','채취일'], ['depth','길이 또는 채취 깊이 및 단위'],
    ['lat','지도 위도 (남위는 음수)','number'], ['lon','지도 경도 (서경은 음수)','number'],
    ['coordinates','시료 좌표 표기'], ['locationNote','위치 설명'],
    ['locationWarning','좌표 확인 필요 사항 (확인되면 비우기)','textarea'],
    ['distanceReviewed','지점 대표 좌표에서 15 km 넘게 떨어진 이유','textarea'],
    ['locationSource.label','좌표 출처명'], ['locationSource.url','좌표 출처 URL','url'],
    ['source.label','근거 자료명','text',true],
    ['source.url','근거 URL','url',true], ['description','시료 설명','textarea']
  ],
  dataset: [
    ['title','자료 제목','text',true], ['category','분석 항목','text',true],
    ['state','공개 형태','select',true,[['open','공개 파일'],['results','논문 수록']]],
    ['paperId','근거 논문','select',true,[]],
    ['scope','코어·분석 구간','text',true], ['variables','분석 변수','text',true],
    ['repository','저장소 또는 출판사'], ['identifier','자료 번호 또는 DOI'], ['url','공개 원문 URL','url',true],
    ['note','자료 설명','textarea']
  ],
  paper: [
    ['title','제목','text',true], ['authors','저자','text',true],
    ['state','공개 형태','select',true,[['published','출간 논문']]],
    ['journal','학술지 또는 학회'],
    ['year','출간 연도','number',true], ['publishedAt','발행일 또는 발표일','date'],
    ['doi','DOI','text',true], ['url','공개 원문 URL','url',true], ['note','자료 설명','textarea']
  ],
  fieldRecords: [
    ['title','기록 제목','text',true], ['source','출처 (논문 서지 또는 보고서명·쪽수)','text',true],
    ['url','원문 또는 해당 쪽 URL','url',true], 
    ['linkText','원문 버튼 문구']
  ]
};

function option(value, text) {
  return new Option(text, value);
}

function fillSelect(select, options, value) {
  select.replaceChildren(...options.map(([id, name]) => option(id, name)));
  if ([...select.options].some((item) => item.value === value)) select.value = value;
}

function selectedSite() {
  return catalog.cores.find((site) => site.id === selectors.site.value);
}

function collection(kind, site) {
  switch (kind) {
    case 'site': return [site];
    case 'sample': return site.samples || [];
    case 'dataset': return catalog.datasets.filter((item) => item.site === site.id);
    case 'paper': return catalog.papers.filter((item) => item.sites.includes(site.id));
    default: return site[kind] || [];
  }
}

function fillSites(value) {
  fillSelect(selectors.site, catalog.cores.map((site) => [site.id, site.name]), value);
}

function fillRecords(value) {
  const kind = selectors.kind.value;
  const records = collection(kind, selectedSite());
  fillSelect(selectors.record, [
    ...records.map((record) => [record.id, record.title || record.name]),
    ['new', kind === 'site' ? '새 지점 추가' : '새 항목 추가']
  ], value);
  renderForm();
}

function currentRecord() {
  return collection(selectors.kind.value, selectedSite()).find((item) => item.id === selectors.record.value);
}

function readNested(record, key) {
  return key.split('.').reduce((value, entry) => value?.[entry], record) ?? '';
}

function labelledControl(text, control, wide = false) {
  const label = document.createElement('label');
  const caption = document.createElement('span');
  caption.textContent = text;
  if (wide) label.className = 'wide';
  label.append(caption, control);
  return label;
}

function renderInput(definition, item) {
  const [key, label, type = 'text', required, choices] = definition;
  const control = document.createElement(type === 'select' || type === 'textarea' ? type : 'input');
  control.name = key;
  control.required = Boolean(required);
  if (control.tagName === 'INPUT') control.type = type;
  if (type === 'number') {
    control.step = key === 'year' ? '1' : 'any';
    const ranges = { lat: [-90, 0], lon: [-180, 180], year: [1900, 2100] };
    [control.min, control.max] = ranges[key];
  }
  const value = readNested(item, key);
  if (key === 'paperId') fillSelect(control, catalog.papers.filter(p => p.sites.includes(selectedSite().id)).map(p=>[p.id, p.year+' · '+p.title]), value);
  else if (type === 'select') fillSelect(control, choices, value);
  else control.value = value;
  fields.append(labelledControl(label, control, type === 'textarea'));
}

function checkboxGroup(name, title, options, values) {
  const fieldset = document.createElement('fieldset');
  const legend = document.createElement('legend');
  const list = document.createElement('div');
  legend.textContent = title;
  list.className = 'option-list';
  for (const [value, label] of options) {
    const control = document.createElement('input');
    const node = document.createElement('label');
    control.type = 'checkbox';
    control.name = name;
    control.value = value;
    control.checked = values.includes(value);
    node.append(control, document.createTextNode(label));
    list.append(node);
  }
  fieldset.append(legend, list);
  return fieldset;
}

function sampleOptions(siteIds) {
  return catalog.cores.filter((site) => siteIds.includes(site.id)).flatMap((site) =>
    (site.samples || []).map((sample) => [sample.id, siteIds.length > 1 ? site.name + ' · ' + sample.name : sample.name]));
}

function renderReportRows(record) {
  const fieldset = document.createElement('fieldset');
  const legend = document.createElement('legend');
  const rows = document.createElement('div');
  const add = document.createElement('button');
  legend.textContent = '현장기록 내용';
  add.className = 'button';
  add.type = 'button';
  add.textContent = '행 추가';
  function addRow([key, value] = ['', '']) {
    const row = document.createElement('div');
    const heading = document.createElement('input');
    const text = document.createElement('textarea');
    row.className = 'record-row';
    heading.name = 'row-heading';
    heading.value = key;
    text.name = 'row-text';
    text.value = value;
    row.append(labelledControl('항목', heading), labelledControl('내용', text));
    rows.append(row);
  }
  for (const row of record?.rows || [['', '']]) addRow(row);
  add.addEventListener('click', () => addRow());
  fieldset.append(legend, rows, add);
  fields.append(fieldset);
}

function renderForm() {
  const kind = selectors.kind.value;
  const record = currentRecord();
  const site = selectedSite();
  fields.replaceChildren();
  for (const definition of types[kind] || types.fieldRecords) renderInput(definition, record);
  if (['paper', 'dataset', 'fieldRecords'].includes(kind)) {
    let siteIds = kind === 'paper' ? record?.sites || [site.id] : [site.id];
    let sampleGroup = checkboxGroup('sampleIds', '관련 시료', sampleOptions(siteIds), record?.sampleIds || []);
    if (kind === 'paper') {
      const sites = checkboxGroup('sites', '연구 지점', catalog.cores.map((item) => [item.id, item.name]), siteIds);
      fields.append(sites);
      sites.addEventListener('change', () => {
        const data = new FormData(form);
        siteIds = data.getAll('sites');
        const updated = checkboxGroup('sampleIds', '관련 시료', sampleOptions(siteIds), data.getAll('sampleIds'));
        sampleGroup.replaceWith(updated);
        sampleGroup = updated;
      });
    }
    fields.append(sampleGroup);
  }
  if (kind === 'fieldRecords') renderReportRows(record);
}

function showStatus(id, message, error = false) {
  const output = $(id);
  output.textContent = message;
  output.toggleAttribute('data-error', error);
}

function writeValues(item, definitions, formData) {
  for (const [key, , kind] of definitions) {
    const text = String(formData.get(key) ?? '').trim();
    const value = kind === 'number' && text !== '' ? Number(text) : text;
    if (kind === 'url' && value && !/^https?:\/\//i.test(value)) throw new Error('http 또는 https 형식의 URL을 입력하세요.');
    const [outer, inner] = key.split('.');
    if (inner) {
      const fallbackLabel = {depthSource:'길이 근거', chronologySource:'연대 근거', locationSource:'좌표 출처'}[outer];
      const source = item[outer] || {label: fallbackLabel};
      item[outer] = { ...source, [inner]: value };
      if (inner === 'url' && !value) delete item[outer];
    } else if (value !== '' || Object.hasOwn(item, key)) {
      item[key] = value;
    }
  }
}

function coordinates(lat, lon) {
  return Math.abs(lat).toFixed(6) + '° ' + (lat < 0 ? 'S' : 'N') + ' · '
    + Math.abs(lon).toFixed(6) + '° ' + (lon < 0 ? 'W' : 'E');
}

function applyEntry(kind, site, old, formData) {
  const item = old ? structuredClone(old) : { id: (kind === 'site' ? 'site' : site.id) + '-' + crypto.randomUUID().slice(0, 8) };
  writeValues(item, types[kind] || types.fieldRecords, formData);
  if (kind === 'site') {
    if (old?.lat !== item.lat || old?.lon !== item.lon) item.coordinates = coordinates(item.lat, item.lon);
    if (!old) Object.assign(item, {tags: [], sources: [item.coordinateSource], fieldDetails: [], fieldRecords: [], samples: []});
  } else if (kind === 'sample') {
    const hasLat = Number.isFinite(item.lat), hasLon = Number.isFinite(item.lon);
    if (hasLat !== hasLon) throw new Error('지도에 표시할 위도와 경도를 함께 입력하세요.');
    const positionChanged = old?.lat !== item.lat || old?.lon !== item.lon;
    if (hasLat && (!item.coordinates || (positionChanged && item.coordinates === old?.coordinates))) {
      item.coordinates = coordinates(item.lat, item.lon);
    } else if (!hasLat && positionChanged && item.coordinates === old?.coordinates) {
      delete item.coordinates;
    }
  } else if (kind === 'paper') {
    item.sites = formData.getAll('sites');
    if (!item.sites.length) throw new Error('연구 지점을 하나 이상 선택하세요.');
  } else if (kind === 'dataset') {
    item.site = site.id;
    const paper = catalog.papers.find(p => p.id === item.paperId && p.sites.includes(site.id));
    if (!paper) throw new Error('이 지점에서 출간된 근거 논문을 선택하세요.');
    if (item.state === 'results' && item.url !== paper.url) throw new Error('논문 수록 자료의 원문 URL은 선택한 논문의 DOI 주소를 사용하세요.');
    if (item.state === 'open' && item.url !== paper.url) item.links = [{label:'관련 논문', url:paper.url}];
    else delete item.links;
  } else if (kind === 'fieldRecords') {
    const values = formData.getAll('row-text');
    item.rows = formData.getAll('row-heading').map((key, index) => [key.trim(), values[index].trim()])
      .filter(([key, value]) => key || value);
    if (!item.rows.length || item.rows.some(([key, value]) => !key || !value)) throw new Error('기록의 항목과 내용을 입력하세요.');
    item.linkText ||= '원문 열기';
  }
  if (formData.has('sampleIds') || item.sampleIds) item.sampleIds = formData.getAll('sampleIds');
  return item;
}

function useEntry(kind, site, old, updated) {
  const collections = { site: catalog.cores, dataset: catalog.datasets, paper: catalog.papers };
  const list = collections[kind] || (site[kind === 'sample' ? 'samples' : kind] ||= []);
  if (old) list[list.indexOf(old)] = updated;
  else list.push(updated);
}

function previewChanges() {
  const list = $('draft-changes');
  list.replaceChildren();
  for (const { type, before, after } of changes.values()) {
    const entry = document.createElement('li');
    const details = document.createElement('details');
    const heading = document.createElement('summary');
    const delta = document.createElement('pre');
    const old = before || {};
    heading.textContent = (before ? '수정 ' : '추가 ') + (after.title || after.name);
    const labelFor = new Map((types[type] || types.fieldRecords).map(([key, label]) => [key, label]));
    delta.textContent = [...new Set([...Object.keys(old), ...Object.keys(after)])]
      .filter((key) => JSON.stringify(old[key]) !== JSON.stringify(after[key]))
      .map((key) => (labelFor.get(key) || ({ sampleIds: '관련 시료', sites: '연구 지점', rows: '기록 내용', coordinates: '좌표' })[key] || key)
        + '\n' + (old[key] === undefined ? '' : JSON.stringify(old[key]) + '\n→ ') + JSON.stringify(after[key])).join('\n\n');
    details.append(heading, delta);
    entry.append(details);
    list.append(entry);
  }
  $('draft-empty').hidden = changes.size > 0;
  $('download-catalog').disabled = !changes.size;
  $('download-changes').disabled = !changes.size;
}

form.addEventListener('submit', (event) => {
  event.preventDefault();
  const kind = selectors.kind.value;
  const old = currentRecord();
  const site = selectedSite();
  try {
    const item = applyEntry(kind, site, old, new FormData(form));
    if (JSON.stringify(item) === JSON.stringify(old)) {
      showStatus('editor-status', '변경된 항목이 없습니다.');
      return;
    }
    useEntry(kind, site, old, item);
    const key = kind + '/' + item.id;
    const prior = changes.get(key);
    const before = prior ? prior.before : old;
    if (JSON.stringify(before) === JSON.stringify(item)) changes.delete(key);
    else changes.set(key, { type: kind, site: kind === 'site' ? item.id : site.id, before, after: item });
    draftDownloaded = false;
    fillSites(kind === 'site' ? item.id : site.id);
    fillRecords(item.id);
    previewChanges();
    showStatus('editor-status', '초안에 반영했습니다. 오른쪽 변경사항에서 확인할 수 있습니다.');
  } catch (error) {
    showStatus('editor-status', error.message, true);
  }
});

function saveFile(name, content, type) {
  const url = URL.createObjectURL(new Blob([content], {type}));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function serialize(data) {
  return catalogueHeader + 'window.atlasCatalog = ' + JSON.stringify(data, null, 2)
    + ';\n\nconst atlasPublicData = ' + JSON.stringify(atlasPublicData, null, 2) + ';\n';
}

async function blobSha(text) {
  const encoder = new TextEncoder();
  const body = encoder.encode(text);
  const header = encoder.encode('blob ' + body.length + '\0');
  const bytes = new Uint8Array(header.length + body.length);
  bytes.set(header);
  bytes.set(body, header.length);
  const hash = await crypto.subtle.digest('SHA-1', bytes);
  return Array.from(new Uint8Array(hash), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

$('download-changes').addEventListener('click', () => {
  saveFile('atlas-changes.json', JSON.stringify([...changes.values()], null, 2) + '\n', 'application/json');
  draftDownloaded = true;
  showStatus('export-status', '검토용 변경 내역을 받았습니다.');
});
// Runs validate.js on the draft; errors block the download, warnings are listed for review.
function checkDraft() {
  if (typeof window.atlasValidate !== 'function') { showStatus('export-status','점검 기능을 불러오지 못해 내보내기를 중단했습니다.',true); return {ok: false}; }
  const {errors, warnings} = window.atlasValidate(catalog, atlasPublicData);
  const before = window.atlasValidate(baseline, atlasPublicData).warnings.map((w) => w.where + w.message);
  const fresh = warnings.filter((w) => !before.includes(w.where + w.message));
  const list = (items) => items.slice(0, 8).map((x) => x.where + ': ' + x.message).join(' / ')
    + (items.length > 8 ? ' 외 ' + (items.length - 8) + '건' : '');
  if (errors.length) {
    showStatus('export-status', '자료 점검에서 오류 ' + errors.length + '건이 나와 배포 파일을 만들지 않았습니다. ' + list(errors), true);
    return {ok: false, note: ''};
  }
  return {ok: true, note: fresh.length ? ' 새로 확인이 필요한 항목 ' + fresh.length + '건: ' + list(fresh) : ''};
}

$('download-catalog').addEventListener('click', async (event) => {
  const button = event.currentTarget;
  const check = checkDraft();
  if (!check.ok) return;
  button.disabled = true;
  showStatus('export-status', 'GitHub의 최신 자료 목록을 확인하고 있습니다.');
  let matchesRemote;
  try {
    const response = await fetch(sourceRoot, { cache: 'no-store', signal: AbortSignal.timeout(8000) });
    if (response.ok) matchesRemote = (await response.json()).sha === await blobSha(serialize(baseline));
  } catch {
    // The review copy remains available when the GitHub API is temporarily unreachable.
  } finally {
    button.disabled = !changes.size;
  }
  if (matchesRemote === false) {
    showStatus('export-status', '편집을 시작한 뒤 저장소의 자료가 변경되었습니다. 변경 내역을 받은 뒤 최신 아틀라스에서 다시 편집하세요.', true);
    return;
  }
  // The about view shows this date as the catalogue's last update (Korea time).
  catalog.updated = new Intl.DateTimeFormat('en-CA', {timeZone: 'Asia/Seoul'}).format(new Date());
  saveFile('catalog.js', serialize(catalog), 'text/javascript;charset=utf-8');
  draftDownloaded = true;
  showStatus('export-status', (matchesRemote
    ? '검토용 catalog.js를 받았습니다. GitHub에서 변경사항을 확인하고 커밋하세요.'
    : '검토 파일을 받았습니다. GitHub 최신본을 확인하지 못했으므로 변경 내역을 검토한 후 반영하세요.') + check.note);
});

selectors.site.addEventListener('change', () => fillRecords());
selectors.kind.addEventListener('change', () => fillRecords());
selectors.record.addEventListener('change', renderForm);
window.addEventListener('beforeunload', (event) => {
  if (!changes.size || draftDownloaded) return;
  event.preventDefault();
  event.returnValue = '';
});
fillSites(new URLSearchParams(location.search).get('site') || 'styx');
fillRecords();
