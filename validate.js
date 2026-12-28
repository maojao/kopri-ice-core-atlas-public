// Catalogue checks shared by the browser editor (edit.html) and the command line (tools/check-catalog.js).
// errors: the catalogue is broken (missing references, sources or valid coordinates).
// warnings: something a person should look at (far-off sample positions, dates outside the season, open location questions).
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.atlasValidate = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // A sample further than this from its site's map point is reported, unless it is a comparison
  // sample or the record carries distanceReviewed. One degree of longitude is about 30 km here,
  // so a mistyped degree in a coordinate lands well beyond this limit.
  const SAMPLE_DISTANCE_KM = 15;

  const isUrl = (value) => typeof value === 'string' && /^https?:\/\/[^\s]+$/.test(value);
  const hasPosition = (item) => Number.isFinite(item?.lat) && Number.isFinite(item?.lon);

  function distanceKm(a, b) {
    const rad = (d) => d * Math.PI / 180;
    const dLat = rad(b.lat - a.lat), dLon = rad(b.lon - a.lon);
    const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLon / 2) ** 2;
    return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(h)));
  }

  // Reads "70°41′ S", "73°51.10′ S", "74°55′48.50″ S" or "73.052272° S".
  // Returns the signed value and the size of its last written unit in km of latitude.
  function parseCoordinatePart(text) {
    const m = String(text).match(/(\d+(?:\.\d+)?)\s*°\s*(?:(\d+(?:\.\d+)?)\s*[′']\s*)?(?:(\d+(?:\.\d+)?)\s*[″"]\s*)?([NSEW])/i);
    if (!m) return null;
    const decimals = (s) => (s.split('.')[1] || '').length;
    let value = Number(m[1]), unitKm;
    if (m[2] !== undefined) value += Number(m[2]) / 60;
    if (m[3] !== undefined) value += Number(m[3]) / 3600;
    if (m[3] !== undefined) unitKm = 111.2 / 3600 / 10 ** decimals(m[3]);
    else if (m[2] !== undefined) unitKm = 111.2 / 60 / 10 ** decimals(m[2]);
    else unitKm = 111.2 / 10 ** decimals(m[1]);
    const hemisphere = m[4].toUpperCase();
    if (hemisphere === 'S' || hemisphere === 'W') value = -value;
    return { value, unitKm, axis: hemisphere === 'N' || hemisphere === 'S' ? 'lat' : 'lon' };
  }

  function parseCoordinates(text) {
    if (typeof text !== 'string' || !text.trim()) return null;
    const parts = text.split('·').map(parseCoordinatePart);
    const lat = parts.find((p) => p?.axis === 'lat');
    const lon = parts.find((p) => p?.axis === 'lon');
    return lat && lon ? { lat: lat.value, lon: lon.value, unitKm: Math.max(lat.unitKm, lon.unitKm) } : null;
  }

  // "2013/14" covers September 2013 to March 2014; a date reads as "2019.01.04" or "2012.02.17–02.19".
  function dateInSeason(season, date) {
    const s = String(season || '').match(/(\d{4})\s*\/\s*(\d{2,4})/);
    const d = String(date || '').match(/(\d{4})\.(\d{1,2})/);
    if (!s || !d) return null;
    const first = Number(s[1]), year = Number(d[1]), month = Number(d[2]);
    return (year === first && month >= 9) || (year === first + 1 && month <= 3);
  }

  return function validate(catalog, publicData) {
    const errors = [], warnings = [];
    const error = (where, message) => errors.push({ where, message });
    const warn = (where, message) => warnings.push({ where, message });
    if (!catalog || !Array.isArray(catalog.cores)) {
      error('catalog', 'atlasCatalog.cores 배열이 없습니다.');
      return { errors, warnings };
    }

    const unique = (label, items) => {
      const seen = new Set();
      for (const item of items) {
        if (!item?.id) error(label, 'id가 없는 항목이 있습니다.');
        else if (seen.has(item.id)) error(label + ' ' + item.id, '중복된 id입니다.');
        else seen.add(item.id);
      }
      return seen;
    };

    // Research outputs (papers, analysed data and their previews) come only from journal papers.
    // Drilling records (where, when and how deep a site or sample was cored) may also cite KOPRI
    // Antarctic activity reports, KPDC records, USAP-DC or the 2025/26 sampling sheet.
    const publications = new Map((catalog.papers || []).map(p => [p.id, p]));
    const byUrl = new Map((catalog.papers || []).map(p => [p.url, p]));
    const reportLink = /(?:library|repository|kpdc)[.]kopri[.]re[.]kr|[\/]bitstream[\/]|[\/]dl_image[\/]|-report-|과제보고서|남극활동\s*보고서/i;
    const unpublished = /in prep(?:aration)?\b|미출간|미공개|준비 중/i;
    const fieldSource = (url) => /^https:\/\/(?:library|repository|kpdc)\.kopri\.re\.kr\//.test(url)
      || /^https:\/\/www\.usap-dc\.org\//.test(url) || /\/data\/nvl-firn-sampling-2025-26\.csv$/.test(url);
    if (reportLink.test(JSON.stringify([catalog.papers, catalog.datasets, publicData]))) error('출처', '연구성과와 분석자료에는 출간 논문과 그 연계 자료만 연결할 수 있습니다.');
    if (unpublished.test(JSON.stringify([catalog, publicData]))) error('출처', '미출간 자료를 가리키는 표현이 있습니다.');
    for (const p of publications.values()) {
      if (p.state !== 'published' || !p.year || !p.doi || p.url !== 'https://doi.org/' + p.doi) error('논문 '+p.id,'출간된 학술지 논문과 일치하는 DOI 링크가 필요합니다.');
    }
    for (const item of catalog.datasets || []) {
      const p = publications.get(item.paperId);
      if (!['open','results'].includes(item.state) || !p?.sites.includes(item.site) || !(item.url===p.url || item.links?.some(l=>l.url===p.url))) error('분석자료 '+item.id,'같은 지점의 근거 논문과 DOI 링크가 필요합니다.');
    }
    for (const item of catalog.datasets || []) {
      const p = publications.get(item.paperId);
      if (item.state === 'results' && item.url !== p?.url) error(item.id,'분석자료의 출처를 근거 논문의 DOI로 연결하세요.');
      if (item.sampleIds?.some(id => !p?.sampleIds?.includes(id))) error(item.id,'근거 논문에 연결된 시료인지 확인하세요.');
    }
    for (const site of catalog.cores) {
      if (site.projectReports?.length) error(site.id,'과제보고서 자료는 싣지 않습니다. 시추·채취 기록은 현장기록(fieldRecords)에 등록하세요.');
      for (const src of [...(site.sources||[]),site.coordinateSource,site.depthSource,site.chronologySource,site.elevationSource,...(site.samples||[]).flatMap(t=>[t.source,t.locationSource,t.lengthSource]),...(site.fieldRecords||[])]) {
        if (!src) continue;
        const paper = byUrl.get(src.url);
        if (src.archive || (paper ? !paper.sites.includes(site.id) : !fieldSource(src.url))) {
          error(site.id,'출처는 이 지점의 출간 논문 DOI이거나 남극활동보고서·KPDC·USAP-DC·2025/26 채취표여야 합니다: ' + src.url);
        }
      }
    }
    const sites = catalog.cores;
    const siteIds = unique('지점', [...sites, ...(catalog.landmarks || [])]);
    const samples = sites.flatMap((site) => (site.samples || []).map((sample) => ({ site, sample })));
    const sampleIds = unique('시료', samples.map((x) => x.sample));
    const datasetIds = unique('분석자료', catalog.datasets || []);
    unique('연구성과', catalog.papers || []);

    const checkPosition = (where, item, required) => {
      if (!hasPosition(item)) {
        if (required) error(where, '위도·경도가 숫자로 들어 있지 않습니다.');
        return;
      }
      if (item.lat > -60 || item.lat < -90) error(where, '위도 ' + item.lat + '는 남위 60° 이남이 아닙니다.');
      if (item.lon < -180 || item.lon > 180) error(where, '경도 ' + item.lon + '가 범위를 벗어났습니다.');
      if (item.coordinates) {
        const written = parseCoordinates(item.coordinates);
        if (!written) warn(where, '좌표 표기 "' + item.coordinates + '"를 읽지 못했습니다.');
        else {
          const gap = distanceKm(item, written);
          if (gap > written.unitKm + 0.05) {
            error(where, '좌표 표기 "' + item.coordinates + '"와 위도·경도(' + item.lat + ', ' + item.lon + ')가 '
              + gap.toFixed(2) + ' km 어긋납니다.');
          }
        }
      }
    };

    const checkSource = (where, source, required) => {
      if (!source) { if (required) error(where, '출처가 없습니다.'); return; }
      if (!isUrl(source.url)) error(where, '출처 URL이 없거나 형식이 맞지 않습니다: ' + (source.url || '(비어 있음)'));
    };

    const checkRefs = (where, ids) => {
      for (const id of ids || []) if (!sampleIds.has(id)) error(where, '존재하지 않는 시료 id를 가리킵니다: ' + id);
    };

    for (const site of sites) {
      const where = '지점 ' + site.id;
      checkPosition(where, site, true);
      checkSource(where + ' · 좌표 출처', site.coordinateSource, true);
      if (!site.sources?.length) error(where, 'sources가 비어 있습니다.');
      (site.sources || []).forEach((s, i) => checkSource(where + ' · sources[' + i + ']', s, true));
      if (site.depthSource) checkSource(where + ' · 길이 출처', site.depthSource, false);
      if (site.chronologySource) checkSource(where + ' · 연대 출처', site.chronologySource, false);
      const primaries = (site.samples || []).filter((s) => s.primary).length;
      if (primaries !== 1) warn(where, '대표 시료(primary)가 ' + primaries + '개입니다.');
      for (const record of [...(site.fieldRecords || []), ...(site.projectReports || [])]) {
        const label = where + ' · 기록 ' + (record.id || record.title);
        if (!isUrl(record.url)) error(label, '원문 URL이 없습니다.');
        checkRefs(label, record.sampleIds);
      }
    }

    for (const landmark of catalog.landmarks || []) checkPosition('참고 지점 ' + landmark.id, landmark, true);

    for (const { site, sample } of samples) {
      const where = '시료 ' + sample.id;
      checkSource(where, sample.source, true);
      if (sample.locationSource) checkSource(where + ' · 좌표 출처', sample.locationSource, false);
      if (sample.lengthSource) checkSource(where + ' · 길이 출처', sample.lengthSource, false);
      checkPosition(where, sample, false);
      if (sample.campaignPosition) checkPosition(where + ' · 채취표 좌표', sample.campaignPosition, true);
      if (hasPosition(sample) && hasPosition(site) && !sample.comparison && !sample.distanceReviewed && !sample.locationWarning) {
        const km = distanceKm(site, sample);
        if (km > SAMPLE_DISTANCE_KM) {
          warn(where, '소속 지점 ' + site.id + '의 지도 좌표에서 ' + km.toFixed(1) + ' km 떨어져 있습니다. '
            + '좌표를 확인하고, 맞다면 distanceReviewed에 이유를 적어 주세요.');
        }
      }
      if (sample.locationWarning) warn(where, '좌표 확인 필요: ' + sample.locationWarning);
      const inSeason = dateInSeason(sample.season, sample.drillDate);
      if (inSeason === false) warn(where, '채취일 ' + sample.drillDate + '이 ' + sample.season + ' 시즌(9월–3월) 밖입니다.');
    }

    for (const dataset of catalog.datasets || []) {
      const where = '분석자료 ' + dataset.id;
      if (!siteIds.has(dataset.site)) error(where, '존재하지 않는 지점을 가리킵니다: ' + dataset.site);
      if (!isUrl(dataset.url)) error(where, '공개 원문 URL이 없습니다.');
      checkRefs(where, dataset.sampleIds);
      (dataset.links || []).forEach((link, i) => { if (!isUrl(link.url)) error(where + ' · links[' + i + ']', 'URL 형식이 맞지 않습니다.'); });
    }

    for (const paper of catalog.papers || []) {
      const where = '연구성과 ' + paper.id;
      for (const id of paper.sites || []) if (!siteIds.has(id)) error(where, '존재하지 않는 지점을 가리킵니다: ' + id);
      if (!isUrl(paper.url)) error(where, '공개 원문 URL이 없습니다.');
      checkRefs(where, paper.sampleIds);
      if (paper.publishedAt && Number(String(paper.publishedAt).slice(0, 4)) !== Number(paper.year)) {
        warn(where, '출간 연도 ' + paper.year + '와 발행일 ' + paper.publishedAt + '이 다릅니다.');
      }
      if (paper.doi && !String(paper.url).toLowerCase().includes(String(paper.doi).toLowerCase())) {
        warn(where, 'URL에 DOI ' + paper.doi + '가 들어 있지 않습니다. 같은 문헌인지 확인해 주세요.');
      }
    }

    if (publicData) {
      for (const [key, views] of Object.entries(publicData)) {
        if (!datasetIds.has(key)) error('미리보기 ' + key, '같은 id의 분석자료가 없어 화면에 표시되지 않습니다.');
        (views || []).forEach((view, i) => {
          if (!isUrl(view.source)) error('미리보기 ' + key + ' [' + i + ']', '출처 URL(source)이 없습니다.');
        });
      }
    }

    return { errors, warnings };
  };
});
