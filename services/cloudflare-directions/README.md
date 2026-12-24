# 한눈 서비스 공용 Cloudflare 경로 프록시

Firebase 결제와 독립적으로 주유한눈·돌봄한눈에서 네이버 자동차 길찾기를 호출한다. 기존 `{summary,path,section}` 계약, Origin 제한, 좌표 검증, 최대 16KiB 요청, upstream 재시도와 오류 안내를 유지한다.

- Worker: `juyuhannun-directions`, POST `/directions`
- 비밀값: Worker에 이미 등록된 `NAVER_MAPS_API_SECRET` 유지. 일반 배포에서 키를 새로 만들거나 복사하지 않는다.
- 테스트: `node --test services/cloudflare-directions/test/*.mjs`
- 배포: `softm/softm.github.io`의 `deploy-juyuhannun-directions.yml`. `cloudflare-account-staging` 환경의 기존 인증정보로 이 저장소의 검증한 SHA를 체크아웃해 배포한다.
- 기존 배포 환경 secrets: `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`.
- API token 권한: 해당 계정 Workers Scripts 편집 및 계정 조회. 다른 서비스 권한은 필요하지 않다.
- 배포 후 실제 URL에서 허용 Origin의 OPTIONS, POST 경로를 검증하고 `public/js/route-mode.js`의 DIRECTIONS_PROXY를 교체한다. 정상 응답 확인 전 프런트엔드 주소는 바꾸지 않는다.
- 메모리 호출 제한은 isolate별 30회/분이며 전역 비용 상한은 아니다. 기존 Firebase 함수도 인스턴스별 제한이었다.

허용 운영 Origin은 `https://softm.github.io`, `https://dolbomhannun.kr`, `https://huyanghannun.softm.net`, `https://homecare.designboard.net`이다.

## 경로 API 선택과 한도

경유지 0~5곳은 Directions 5(`/map-direction/v1/driving`), 6~15곳은 Directions 15를 사용한다. 레이더는 경유지가 없으므로 Directions 5 대상이다. 두 API 모두 기존 키와 `{summary,path,section}` 응답 계약을 사용한다.

2026-11-26 콘솔에서 Directions 15 월 한도 3,000/3,000 소진과 Directions 5 0/60,000을 확인했다. 모든 요청을 Directions 15로 보내던 코드를 수정했으며 요금·한도 설정은 변경하지 않았다. 한도 오류는 `DIRECTIONS_QUOTA_EXCEEDED`와 15분 재시도 대기로 전달하며 다른 API로 무조건 재시도하지 않는다.

- 경유지 0/1/5/6/15 경계와 응답 계약을 포함한 테스트 13개 통과.
- [배포 실행](https://github.com/softm/softm.github.io/actions/runs/45788932958) 성공, 운영 헤더 `X-Care-Directions-Version:20261126-2` 확인.
- 행운·덕안·통일 주유소 실제 경로 응답 HTTP 200 확인. Android 저장소의 Directions 5 응답 fixture로 반대편 제외와 같은 편 유지도 검증한다.
