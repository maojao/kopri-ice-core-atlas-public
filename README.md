# KOPRI 빙하코어 아틀라스 · 공개 자료

극지연구소(KOPRI) 남극 빙하코어의 시추 지점, 시료, 공개 분석자료와 출간 논문·학회 초록을 지도에서 찾아보는 정적 사이트입니다.

- 사이트: https://maojao.github.io/kopri-ice-core-atlas-public/
- 편집 화면: https://maojao.github.io/kopri-ice-core-atlas-public/edit.html

모든 항목에는 공개 출처(논문, 학회 초록, 남극활동보고서, 과제보고서, 데이터 저장소)의 URL이 붙어 있어야 합니다.

## 파일 구성

| 파일 | 내용 |
| --- | --- |
| `index.html` | 사이트 본체. 지도(EPSG:3031), 지점·시료·분석자료·연구성과·소개 화면, 자료 미리보기 그래프 |
| `viz.js` | 사이트 안에서 바로 그리는 SVG 그래프: 분석자료 카드·지점 개요의 수치 그래프(짧은 깊이 프로파일은 깊이가 아래로), 소개 화면의 시즌별 채취 지점·코어 길이·연도별 연구성과 |
| `explore.js`, `explore.css` | 시료 목록 화면, 시료 CSV·GeoJSON과 분석자료·연구성과 CSV·DOI 목록 내보내기 |
| `catalog.js` | 자료 목록 전체. `window.atlasCatalog`(지점·시료·분석자료·논문)와 `atlasPublicData`(미리보기용 표·그림 정보) |
| `data/*.csv` | 사이트에서 그래프로 보여 주는 재배포 자료 (아래 라이선스 참고) |
| `edit.html`, `editor.js` | 브라우저 편집 화면. 수정한 `catalog.js`를 내려받아 GitHub에 올리는 방식 |
| `validate.js` | 자료 목록 점검 규칙. 편집 화면과 명령줄이 같이 씁니다 |
| `tools/check-catalog.js` | 명령줄 점검. 오류가 있으면 종료 코드 1 |
| `tools/format-catalog.js` | `catalog.js`를 편집 화면이 쓰는 형식으로 다시 씁니다 |

## 자료 구조 (`window.atlasCatalog`)

- `cores[]` — 지점. `id`, `name`, `group`(victoria·west·east), `class`(firn·blue), `lat`·`lon`(남위·서경은 음수), `coordinates`(표기 문자열), `coordinateSource`, `sources[]`, `depth`, `chronology`, `fieldRecords[]`, `projectReports[]`, `samples[]`
  - `samples[]` — 시료. `id`, `name`, `kind`, `season`, `drillDate`, `depth`, `source`, 선택적으로 자체 좌표(`lat`·`lon`·`coordinates`·`locationSource`), `primary`(지점의 대표 시료), `comparison`(비교 연구용 시료)
- `datasets[]` — 분석자료. `site`, `state`(open·record·results·report), `url`, `sampleIds[]`
- `papers[]` — 논문·초록. `sites[]`, `state`(published·abstract), `year`, `publishedAt`, `doi`, `url`, `sampleIds[]`
- `landmarks[]` — 지도 참고 지점(Talos Dome, 장보고기지)
- `updated` — 자료 목록을 마지막으로 고친 날(YYYY-MM-DD). 편집 화면이 배포 파일을 만들 때 한국 시간 기준으로 적고, 소개 화면에 표시됩니다.

`sampleIds`는 시료 `id`를 가리키며, 연결된 시료를 고르면 해당 분석자료·논문·현장기록만 보입니다.

### 좌표 점검용 필드

- `locationWarning` — 원문 좌표가 의심스럽지만 아직 확인하지 못했을 때 그 이유를 적습니다. 사이트의 시료 화면과 목록에 "좌표 확인 필요"로 표시되고, 점검 결과에도 계속 남습니다. 확인되면 좌표를 고치고 이 필드를 비웁니다.
- `distanceReviewed` — 시료가 소속 지점의 지도 좌표에서 15 km 넘게 떨어져 있는데 그것이 맞을 때 이유를 적습니다. (비교 시료 `comparison: true`는 제외)

## 수정하는 방법

1. **편집 화면에서**: `edit.html`에서 고치고 "배포 파일 받기"로 `catalog.js`를 내려받은 뒤, 저장소의 Upload files로 올립니다. 내려받기 전에 자동 점검이 돌며, 오류가 있으면 파일을 만들지 않습니다.
2. **직접 수정**: `catalog.js`를 고친 뒤 아래를 실행합니다.

   ```sh
   node tools/format-catalog.js   # 편집 화면과 같은 형식으로 정리
   node tools/check-catalog.js    # 점검
   ```

   편집 화면은 GitHub의 `catalog.js`가 자기가 쓰는 형식과 똑같은지 비교해 "편집 중에 저장소가 바뀌었는지"를 판단합니다. 형식이 다르면 편집 화면이 매번 변경됐다고 판단하므로 꼭 정리해 주세요.

## 자동 점검

`catalog.js`가 바뀌는 push와 PR마다 GitHub Actions(`.github/workflows/check-catalog.yml`)가 `tools/check-catalog.js`를 실행합니다.

- **오류** (점검 실패): 중복 id, 없는 시료·지점을 가리키는 참조, 출처 URL 누락, 남위 60° 밖 좌표, 좌표 표기 문자열과 위도·경도의 불일치, 편집 화면 형식과 다른 파일
- **확인 필요** (통과하되 목록에 표시): 지점에서 15 km 넘게 떨어진 시료, 시즌(9–3월) 밖 채취일, 출간 연도와 발행일 불일치, URL에 DOI가 없는 논문, `locationWarning`이 남은 시료

## 화면 안 그래프

분석자료에 수치 표(`atlasPublicData`의 `rows`, 또는 이 사이트에 둔 `./data/*.csv`)가 있으면 카드와 지점 개요에 그래프를 바로 그립니다. 축은 각 미리보기의 `x`, `y` 열이고, 연도·연대·깊이·거리·시료 번호처럼 순서를 나타내는 가로축일 때만 선으로 잇습니다. 깊이 프로파일(관측 400개 이하)은 깊이가 아래로 늘어나게 그립니다. CC BY 등으로 공개된 논문 그림(`kind: "figure"`)은 썸네일로 보여 줍니다. 그래프를 누르면 축을 바꾸고 표를 볼 수 있는 미리보기가 열립니다.

## 배경 지도와 자료 라이선스

- 배경 지도: British Antarctic Survey의 REMA v2 100 m 지형 음영과 IBCSO v2 해저 지형 (Open Government Licence 3.0). Victoria Land 예비 지도는 Natural Earth 자료입니다.
- `data/styx-ro2025-ions.csv`, `data/styx-ro2025-accumulation.csv`: Ro et al. (2025), *Journal of Glaciology*, 보충자료 Table S1·S3 (CC BY 4.0) — https://doi.org/10.1017/jog.2025.10074
- `data/nvl-firn-sampling-2025-26.csv`: 2025/26 하계연구 현장활동 발표자료의 펀코어 채취표(공개 허용분)
- 그 밖의 자료는 각 원출처로 연결하며, 열람·이용 조건은 원출처를 따릅니다.
