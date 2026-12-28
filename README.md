# KOPRI 빙하코어 아틀라스 · 출간 연구

[지도와 시료](https://maojao.github.io/kopri-ice-core-atlas-public/) · [편집](https://maojao.github.io/kopri-ice-core-atlas-public/edit.html)

학술지에 출간된 연구에 근거해 지점, 시료, 현장기록과 분석자료를 연결합니다. 분석자료는 논문 본문과 보충표 또는 논문에 대응하는 데이터 저장소에서 확인할 수 있습니다.

시추 지점과 시료의 위치·시기·길이(시추 기록)는 출간 논문 외에 극지연구소 남극활동보고서, KPDC·USAP-DC 등록 정보, 2025/26 펀코어 채취표도 출처로 씁니다. 그래서 출간 논문이 아직 없는 지점도 지도에 남습니다. 연구성과와 분석자료에는 이 출처를 쓰지 않습니다. `validate.js`가 이 구분을 점검합니다.

## 자료 추가와 점검

1. 출간 논문의 DOI와 채취 지점을 확인합니다. 같은 지역의 다른 시료나 논문에 수록되지 않은 구간이 섞여 있지 않은지 검토합니다.
2. 편집 화면에서 논문과 근거 자료를 연결합니다. 각 분석자료의 `paperId`는 같은 지점의 논문을 가리키고 원문 또는 추가 링크가 해당 DOI와 일치해야 합니다.
3. 변경한 `catalog.js`를 올리기 전에 `node tools/check-catalog.js`로 검사합니다. 파일 자체, 그림, 내보내기 링크와 표의 모든 행도 확인합니다. 이전 배포본을 덮어쓰지 마세요.

## 배경 지도와 자료 라이선스


- 배경 지도: British Antarctic Survey의 REMA v2 100 m 지형 음영과 IBCSO v2 해저 지형 (Open Government Licence 3.0). Victoria Land 예비 지도는 Natural Earth 자료입니다.
- `data/styx-ro2025-ions.csv`, `data/styx-ro2025-accumulation.csv`: Ro et al. (2025), *Journal of Glaciology*, 보충자료 Table S1·S3 (CC BY 4.0) — https://doi.org/10.1017/jog.2025.10074
- `data/nvl-firn-sampling-2025-26.csv`: 2025/26 하계 상부 펀코어 채취표 8건 (홍상범, 2025/26 하계연구 현장활동 발표자료 2번 슬라이드 전사)
- 그 밖의 자료는 각 원출처로 연결하며, 열람·이용 조건은 원출처를 따릅니다.
