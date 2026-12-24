# 검색용 정적 페이지

[한눈 SEO·GEO 1.0.0](https://github.com/softm/hannun-seo-geo/releases/tag/v1.0.0) 모듈만 빌드에서 사용한다. Node 22 이상에서 CI는 고정 커밋을 .seo-geo에 체크아웃한다. 로컬은 같은 파일이 없을 때 해당 커밋에서 받아 SHA-256을 확인한다. 오프라인에서는 릴리스 index.mjs를 .seo-geo/에 두면 된다.

버전 변경 시 Pages 워크플로와 scripts/seo-library.mjs의 커밋 및 체크섬을 함께 교체하고 node --test tests/seo.test.mjs와 Pages 빌드로 검증한다. 배포 후 region/, guide/, sitemap.xml, llms.txt의 호스트 및 경로를 확인한다. 장애 시 도입 PR만 revert하고 기존 데이터 보존 방식으로 다시 배포한다.
