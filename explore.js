'use strict';
// Sample, site, and collection coordinates have different levels of precision.
function samplePosition(sample) {
  const site = siteById.get(sample.site);
  const point = hasPosition(sample) ? sample : sample.primary && hasPosition(site) ? site : null;
  const scope = !point ? '개별 좌표 없음' : sample.positionScope || (point === site ? '대표 좌표' : '시료 좌표');
  const source = point === site ? site.coordinateSource : point ? sample.locationSource || sample.source : null;
  return {point, scope, source};
}
function rowPosition(s) {
  if(el('samples-set')?.value==='nvl-2025' && s.campaignPosition) return {point:s.campaignPosition,scope:'채취표 좌표',source:s.lengthSource};
  return samplePosition(s);
}
function sampleGroup(s) {
  if (/블루아이스/.test(s.kind)) return '블루아이스';
  if (/Snow Pit|눈 시료/i.test(s.kind)) return 'Snow Pit';
  if (/펀공기/.test(s.kind)) return '펀공기';
  if (/펀코어/.test(s.kind)) return '펀코어';
  return '빙하·빙설 코어';
}
function sampleFields(sample) {
  const site = siteById.get(sample.site);
  return [sample.name,sample.id,sample.coordinates,sample.season,sample.drillDate,sample.kind,
    sampleGroup(sample),sample.depth,site.name,site.aliases,site.region,
    sample.comparison?'비교':'',sample.campaign?'채취표':'',/펀코어/.test(sample.kind)?'firn core':'',
    ...listSiteData(sample.site,sample.id).flatMap(x=>[x.title,x.category,x.variables,x.identifier])];
}
function dateFor(s) {return s.drillDate || (s.primary ? siteById.get(s.site).drillDates : '') || '';}
function recordCounts(id,sample='') {
  const site = siteById.get(id);
  return {data:listSiteData(id,sample).length, papers:listSitePapers(id,sample).length,
    field:[...site.fieldRecords||[],...site.projectReports||[]].filter(x=>inSample(x,sample)).length};
}
const viewFilters={
  samples:{q:'samples-query',site:'samples-site',season:'samples-season',kind:'samples-kind',set:'samples-set'},
  data:{q:'data-query',site:'data-site',type:'data-type',access:'data-access'},
  papers:{q:'paper-query',site:'paper-site',state:'paper-state',year:'paper-year',sort:'paper-sort'}
};
let dataMode='all';
let resultSamples=[];
function readFilterRoute(name,options) {
  const params=new URLSearchParams(options);
  for(const [key,id] of Object.entries(viewFilters[name])) {
    const input=el(id);
    if(key==='q') input.value=params.get(key)||'';
    else input.value=[...input.options].some(o=>o.value===params.get(key))?params.get(key):'all';
  }
  if(name==='data') {
    dataMode=['numeric','figure'].includes(params.get('mode')) ? params.get('mode') : 'all';
    setDataMode();
  }
}
function writeFilterRoute(name) {
  const params=new URLSearchParams();
  for(const [key,id] of Object.entries(viewFilters[name])) {
    const v=el(id).value;
    if(v && (key==='q'||v!=='all')) params.set(key,v);
  }
  if(name==='data' && dataMode!=='all') params.set('mode',dataMode);
  history.replaceState(null,'','#'+name+(params.size?'?'+params:''));
}
function previewKind(item) {
  const options=dataViewer.get(item);
  if(options.some(x=>x.kind==='rows'||(x.kind==='file'&&x.url?.startsWith('./'))))return 'numeric';
  if(options.some(x=>['figure','pdf'].includes(x.kind)))return 'figure';
  return 'other';
}
function setDataMode() {
  for(const button of el('data-mode').querySelectorAll('[data-mode]'))button.setAttribute('aria-pressed',String(button.dataset.mode===dataMode));
}
function csvDownload(filename,headers,rows) {
  const quote = value=>{
    let cell = String(value??'');
    if(/^\s*[=+@\-\t\r]/.test(cell) && !/^[-+]?\d+(\.\d+)?(e[+-]?\d+)?$/i.test(cell))cell="'"+cell;
    return '"'+cell.replaceAll('"','""')+'"';
  };
  saveAtlasFile(filename,'text/csv;charset=utf-8','\uFEFF'+[headers,...rows].map(r=>r.map(quote).join(',')).join('\r\n')+'\r\n');
}
function saveAtlasFile(name,type,text) {
  const a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob([text],{type}));
  a.download=name;document.body.append(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(a.href),30000);
}
function exportSamples(format) {
  const rows=resultSamples.map(sample=>{
    const site=siteById.get(sample.site);
    const {point,scope,source}=rowPosition(sample);
    const counts=recordCounts(site.id,sample.id);
    return {sample_id:sample.id,site:site.name,sample:sample.name,kind:sample.kind,
      comparison:!!sample.comparison,season:sample.season||'',date_reported:dateFor(sample),
      length_or_sampling_depth:sample.depth||'',latitude:point?.lat??'',longitude:point?.lon??'',
      location_type:scope,location_note:sample.locationNote||(sample.primary?site.coordinateNote:'')||'',
      location_warning:sample.locationWarning||'',
      source:sample.source?.url||'',location_source:source?.url||'',length_source:sample.lengthSource?.url||(sample.primary?site.depthSource?.url:'')||sample.source?.url||'',
      datasets:counts.data,research:counts.papers,field_records:counts.field,
      atlas:new URL(siteRoute(site.id,'overview','',sample.id),location.href).href};
  });
  if(!rows.length)return;
  if(format==='csv')csvDownload('kopri-samples.csv',Object.keys(rows[0]),rows.map(r=>Object.values(r)));
  else {
    const features=rows.filter(r=>Number.isFinite(r.latitude)&&Number.isFinite(r.longitude)).map(properties=>({
      type:'Feature',id:properties.sample_id,properties,
      geometry:{type:'Point',coordinates:[properties.longitude,properties.latitude]}
    }));
    saveAtlasFile('kopri-samples.geojson','application/geo+json',JSON.stringify({type:'FeatureCollection',features},null,2));
  }
}
function sampleRow(s) {
  const site=siteById.get(s.site);
  const {point,scope}=rowPosition(s);
  const route=tab=>siteRoute(site.id,tab,'',s.id);
  const counts=recordCounts(site.id,s.id);
  const links=Object.entries({data:'분석',papers:'성과',field:'현장'}).map(([k,v])=>
    counts[k]?'<a href="'+route(k)+'">'+v+' <b>'+counts[k]+'</b></a>':'').join('');
  const badge=(s.comparison?'<small class="compare-tag">비교</small>':'')
    +(s.locationWarning?'<small class="compare-tag check-tag" title="'+escape(s.locationWarning)+'">좌표 확인 필요</small>':'');
  const date=dateFor(s);
  return '<tr><td><a class="sample-name" href="'+route('overview')+'">'+escape(s.name)+'</a>'+badge+
    '<span class="minor">'+escape(site.name+' · '+s.kind)+'</span></td>'+
    '<td data-col="시즌">'+escape(s.season||'미확인')+(date&&date!==s.season?'<span class="minor">'+escape(date)+'</span>':'')+'</td>'+
    '<td data-col="길이·깊이" class="sample-length">'+escape(s.depth||'미확인')+'</td>'+
    '<td data-col="위치">'+(point?'<a class="sample-coord" href="'+route('overview')+'" title="지도에서 보기">'+
      escape(point.coordinates||point.lat+', '+point.lon)+'</a>':'')+
      '<span class="minor">'+escape(scope)+'</span></td>'+
    '<td data-col="연결"><div class="item-links">'+(links||'<span class="minor">개별 연결 없음</span>')+'</div></td></tr>';
}
function filterSamples(values) {
  const {q,season,site,kind,set}=values;
  const exact=q.trim() && allSamples.find(s=>normalize(s.id)===normalize(q)||normalize(s.name)===normalize(q));
  return allSamples.filter(s=>
    (season==='all'||(s.season||'unknown')===season) &&
    (site==='all'||s.site===site||'region-'+siteById.get(s.site).group===site) &&
    (kind==='all'||sampleGroup(s)===kind) &&
    (set==='all'||s.campaign===set||set==='primary'&&s.primary||set==='comparison'&&s.comparison||
      set==='position'&&samplePosition(s).point||set==='linked'&&listSiteData(s.site,s.id).length) &&
    (exact?s===exact:!q||matches(q,sampleFields(s)))
  ).sort((a,b)=>String(b.season||'').localeCompare(String(a.season||'')) ||
     (set==='nvl-2025'?dateFor(a).localeCompare(dateFor(b)):a.site.localeCompare(b.site)||Number(!!b.primary)-Number(!!a.primary)) ||
     a.name.localeCompare(b.name,'ko',{numeric:true}));
}
function showSamples() {
  const values=Object.fromEntries(Object.entries(viewFilters.samples).map(([k,id])=>[k,el(id).value]));
  resultSamples=filterSamples(values);
  const located=resultSamples.filter(s=>samplePosition(s).point).length;
  const groups=new Set(resultSamples.map(s=>s.site)).size;
  el('sample-share').href=location.hash||'#samples';
  el('inventory-status').innerHTML='<strong>'+resultSamples.length+'건</strong> · '+groups+'개 지점 · 좌표 포함 '+located+'건';
  document.querySelector('[data-export="csv"]').disabled=!resultSamples.length;
  document.querySelector('[data-export="geojson"]').disabled=!located;
  el('inventory-results').innerHTML=resultSamples.length?
    '<table class="sample-table" aria-label="조건에 맞는 채취 기록"><thead><tr><th scope="col">시료 · 지점</th><th scope="col">시즌 · 채취일</th>'+
    '<th scope="col">길이·채취 깊이</th><th scope="col">좌표 · 위치 구분</th><th scope="col">연결 자료</th></tr></thead><tbody>'+
    resultSamples.map(sampleRow).join('')+'</tbody></table>':empty('검색 결과가 없습니다. 필터를 초기화하거나 검색어를 바꿔 보세요.');
  el('inventory-note').innerHTML=(values.set==='nvl-2025'?'<a href="./data/nvl-firn-sampling-2025-26.csv">홍상범 · 원채취표 전사 CSV (8건)</a> · 이 목록은 채취표 좌표를 사용합니다. 지도에서는 KPDC의 소수점 좌표와 수 m 차이가 날 수 있습니다. ':'')+
    '묶음 채취와 비교 연구 시료를 포함한 기록 수입니다. 길이와 분석 깊이는 출처의 표현을 따릅니다. CSV에는 검색 결과 전체를, GeoJSON에는 좌표가 있는 행만 담습니다. 대표점은 개별 시료 위치와 다를 수 있습니다.';
}
function setupExplorer() {
  const counts={map:cores.length,samples:allSamples.length,data:datasets.length,papers:papers.length};
  for(const link of document.querySelectorAll('[data-nav]')) {
    const count=document.createElement('span');
    count.className='nav-count';count.textContent=counts[link.dataset.nav];count.setAttribute('aria-hidden','true');link.append(count);
  }
  const seasons=[...new Set(allSamples.map(s=>s.season).filter(Boolean))].sort().reverse();
  const kinds=[...new Set(allSamples.map(sampleGroup))].sort();
  selectFilters('samples-season','전체 시즌',[...seasons.map(y=>[y,y]),['unknown','시즌 미확인']]);
  selectFilters('samples-kind','전체 유형',kinds.map(k=>[k,k]));
  selectFilters('samples-site','전체 지점',[['region-victoria','Victoria Land 전체'],['region-west','Amundsen Sea 전체'],['region-east','Vostok 지역'],...cores.map(c=>[c.id,c.name])]);
  for(const id of Object.values(viewFilters.samples))el(id).addEventListener('input',()=>{writeFilterRoute('samples');showSamples();});
  el('samples-reset').addEventListener('click',()=>{readFilterRoute('samples','');writeFilterRoute('samples');showSamples();});
  for(const button of document.querySelectorAll('[data-export]'))button.addEventListener('click',()=>exportSamples(button.dataset.export));
  el('data-mode').addEventListener('click',event=>{
    const button=event.target.closest('button[data-mode]');if(!button)return;
    dataMode=button.dataset.mode;setDataMode();writeFilterRoute('data');renderCatalog('data');
  });
}

function highlightPeer(target,lit) {
  const card=target.closest('.site-card');
  const pin=target.closest('.map-pin[data-site]');
  if(!card&&!pin)return;
  const id=card?.dataset.selectSite || pin.dataset.site;
  const peer=card?el('map-points').querySelector('[data-site="'+CSS.escape(id)+'"]'):
    el('site-directory').querySelector('[data-select-site="'+CSS.escape(id)+'"]');
  peer?.classList.toggle('spotlight',lit);
}
for(const type of ['mouseover','mouseout','focusin','focusout']){
  document.addEventListener(type,e=>highlightPeer(e.target,type==='mouseover'||type==='focusin'));
}

// CSV and DOI-list exports for the data and papers views; they use what the view shows now.
let listNotice;
function listNotify(text) {
  const status=el('share-status');
  status.textContent=text;
  clearTimeout(listNotice);
  listNotice=setTimeout(()=>{status.textContent='';},4000);
}
async function exportList(kind) {
  const siteNames=ids=>ids.map(id=>siteById.get(id)?.name||id).join('; ');
  if(kind==='papers-csv') {
    csvDownload('kopri-ice-core-papers.csv',
      ['id','year','published','state','authors','title','journal','doi','url','sites','sample_ids'],
      shownLists.papers.map(p=>[p.id,p.year,p.publishedAt||'',styles[p.state]?.label||p.state,p.authors||'',p.title,p.journal||'',p.doi||'',p.url||'',siteNames(p.sites),(p.sampleIds||[]).join('; ')]));
  } else if(kind==='data-csv') {
    csvDownload('kopri-ice-core-datasets.csv',
      ['id','site','access','category','title','scope','variables','repository','identifier','url','sample_ids'],
      shownLists.data.map(d=>[d.id,siteNames([d.site]),styles[d.state]?.label||d.state,d.category||'',d.title,d.scope||'',d.variables||'',d.repository||'',d.identifier||'',d.url||'',(d.sampleIds||[]).join('; ')]));
  } else if(kind==='papers-doi') {
    const dois=[...new Set(shownLists.papers.map(p=>p.doi).filter(Boolean))];
    const missing=shownLists.papers.length-shownLists.papers.filter(p=>p.doi).length;
    if(!dois.length){listNotify('검색 결과에 DOI가 있는 항목이 없습니다.');return;}
    try {
      await navigator.clipboard.writeText(dois.join('\n'));
      listNotify('DOI '+dois.length+'건을 복사했습니다.'+(missing?' DOI가 없는 '+missing+'건은 빠졌습니다.':''));
    } catch { listNotify('클립보드에 복사하지 못했습니다. 브라우저의 클립보드 권한을 확인해 주세요.'); }
  }
}
document.addEventListener('click',event=>{
  const button=event.target.closest('[data-list-export]');
  if(button) exportList(button.dataset.listExport);
});
