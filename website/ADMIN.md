# LUDENS 콘텐츠 관리

`/admin`은 활동과 프로젝트를 관리하는 별도 화면입니다. 주소를 아는 것만으로 편집 권한이 생기지 않습니다. 모든 관리 API와 작업본 미리보기를 서버에서 인증합니다.

## 운영 연결: Vercel

운영 도메인은 `https://khuludens.com`입니다. Google OAuth 웹 클라이언트에는 아래 값을 등록합니다.

- 이름: `LUDENS 관리자`
- 승인된 JavaScript 원본: 비워두기 (서버 OAuth 방식)
- 승인된 리디렉션 URI: `https://khuludens.com/api/auth/callback/google`
- 배포 서비스 환경 변수: `AUTH_URL=https://khuludens.com`

1. Vercel 프로젝트에 `khuludens-21/Ludens-homepage_26` 저장소를 연결합니다. Root Directory는 저장소 루트, Production Branch는 `main`입니다. 현재 새 사이트 소스와 `website/content`를 먼저 커밋·업로드해야 합니다. GitHub Actions는 검증만 실행하며 실제 배포는 Vercel Git 연동이 담당합니다.
2. Vercel 프로젝트의 **Settings → Environment Variables → Production**에 `.env.production.local`의 `AUTH_URL`, `AUTH_GOOGLE_ID`, `AUTH_GOOGLE_SECRET`, `AUTH_SECRET`, `ADMIN_CONTENT_KEY`, `ADMIN_GITHUB_REPOSITORY`, `ADMIN_GITHUB_BRANCH`, `ADMIN_GITHUB_TOKEN`을 등록합니다. 이 로컬 파일은 Git에서 제외되므로 자동으로 전송되지 않습니다. Preview 환경에는 운영 비밀 키를 복사하지 마세요. 설정 변경 후 새 배포가 필요합니다. **비밀 키와 GitHub 토큰을 프런트엔드 코드, Git, 메신저에 올리지 마세요.**
3. Google Cloud에서 웹 애플리케이션 OAuth 클라이언트를 만들고 승인된 리디렉션 URI를 `https://khuludens.com/api/auth/callback/google`로 등록합니다. 배포 서비스의 `AUTH_URL`은 `https://khuludens.com`으로 설정합니다. 관리자 계정은 `khuludens@gmail.com`이며 Google에서 이메일이 인증된 경우에만 승인합니다. 계정 정책은 `website/lib/admin-security.mjs`의 `ADMIN_EMAIL`에서 관리합니다. 기존 계정의 세션도 매 요청에서 다시 검사합니다.
4. `AUTH_SECRET`과 `ADMIN_CONTENT_KEY`를 **서로 다른** 32자 이상 난수로 지정합니다. 예: `node -e "console.log(require('node:crypto').randomBytes(48).toString('hex'))"`. `ADMIN_CONTENT_KEY`는 작업본과 휴지통을 복호화하는 키이므로 별도로 안전하게 백업하고 계속 유지해야 합니다.
5. GitHub에서 선택한 저장소에만 **Contents: Read and write** 권한을 가진 fine-grained 토큰을 발급해 `ADMIN_GITHUB_TOKEN`에 등록합니다. 저장소와 배포 브랜치도 지정합니다. 브랜치 보호 규칙이 직접 쓰기를 막고 있으면 공개 반영은 실패합니다. 보호 규칙을 무조건 해제하지 말고 배포 전용 브랜치/권한을 정하세요. 토큰 만료 전 교체하세요.
6. Google 로그인, 권한 없는 계정의 거절, 사진 저장, 작업본 미리보기까지 확인하고 시험용 기록 하나로 배포까지 점검합니다. 환경 변수를 연결하기 전에는 운영 저장/반영이 닫혀 있습니다.

`vercel.json`에서 Next.js, `npm ci`, `npm run build`를 지정합니다. 관리 API의 최대 실행 시간은 60초입니다. `scripts/vercel-ignore-build.mjs`는 마지막으로 성공한 같은 브랜치 배포(`VERCEL_GIT_PREVIOUS_SHA`)와 비교해 **암호화 작업본 또는 초안 사진만 변경된 경우** 배포를 건너뜁니다. 공개 JSON·이미지·코드가 함께 바뀌면 빌드합니다. 첫 배포, 비어 있는 비교 결과, 얕은 Git 이력으로 비교할 수 없는 경우에도 빌드합니다. `HEAD^`만 비교하면 여러 커밋을 한 번에 올릴 때 공개 변경을 놓칠 수 있어 사용하지 않습니다. Vercel 설정 화면에 기존 Ignored Build Step 재정의가 있다면 저장소의 명령과 일치하는지 확인하세요. [Vercel 설정 문서](https://vercel.com/docs/project-configuration/vercel-json), [Ignored Build Step 문서](https://vercel.com/kb/guide/how-do-i-use-the-ignored-build-step-field-on-vercel).

프로덕션 서버 파일 추적에서 `.ludens-admin`, `.env*`, `.git`을 제외합니다. `npm run build`의 마지막 단계에서 서버 배포 파일 목록을 검사해 이 경로들이 포함되면 실패시킵니다. 운영 초안은 GitHub에서 인증 후 읽으며 서버 배포 파일과 분리합니다.

## 운영 흐름

1. 활동 기록 또는 포트폴리오에서 **추가**하거나 기존 카드를 **수정**합니다.
2. 사진을 올리고 필수 항목을 입력한 뒤 **작업본 저장**을 누릅니다. 상세 소개, 개발자·스택·기간, 시스템·제작 과정, 수상 기록도 수정할 수 있습니다. ID는 처음 저장한 뒤 바뀌지 않습니다.
3. **미리보기**는 마지막으로 저장한 작업본을 새 탭에서 보여줍니다. 저장하지 않은 수정은 미리보기에 표시되지 않습니다.
4. **공개 반영**에서 변경 목록을 확인하고 적용합니다. 활동·프로젝트·수상·대표 프로젝트 참조·새 공개 이미지를 **한 Git 커밋으로** 반영합니다. 완료 메시지는 커밋 생성 성공을 뜻하며, 방문객 화면은 호스팅의 빌드/배포가 성공한 뒤 바뀝니다. 호스팅의 배포 상태도 확인하세요.
5. 공개 설정을 **비공개 보관**으로 바꾸거나 휴지통으로 옮긴 항목은 공개 반영 시 목록에서 제외됩니다. 이전에 공개했던 파일·이미지는 Git 기록이나 기존 URL에 남을 수 있습니다. 개인정보의 완전 삭제 절차와는 다릅니다.

**사이트 정보 → 지원하기 링크**에서 지원서 주소를 바꿀 수 있습니다. HTTPS 주소를 입력해 작업본을 저장하고 공개 반영하면 헤더, 모바일 메뉴, 홈 하단, 지원 안내 페이지의 버튼이 새 주소로 연결됩니다.

**사이트 정보 → 홈 통계 카드**에서 홈의 통계 카드 네 개의 제목과 표시값을 수정할 수 있습니다. `350명+`처럼 단위나 기호를 포함해 입력한 값이 공개 반영 후 표시됩니다.

## 저장과 복구

- 작업본과 휴지통은 저장소의 `.ludens-admin/workspace.enc`에 보관합니다. 아직 공개하지 않은 사진은 `.ludens-admin/media/`에 사진별로 보관합니다. 두 경로 모두 AES-256-GCM으로 암호화합니다. 복구에는 두 경로의 백업과 `ADMIN_CONTENT_KEY`가 필요합니다.
- 새 공개 사진은 최대 1600px WebP로 변환하고 메타데이터를 제거합니다. 입력은 JPG/PNG/WebP, 최대 3MB·2,400만 화소입니다. 공개 반영할 때 400·800px 반응형 사진과 이미지 목록도 같은 커밋에 포함합니다. 새 업로드는 최대 약 900KB이며, 사진을 제외한 암호화 작업본 파일은 12MiB로 제한합니다. 원본 대용량 파일/영상은 이 작업실에 올리지 않고 영상 링크를 사용합니다. 규모가 커지면 전용 미디어 저장소로 전환하세요.
- 두 탭이 동시에 수정하면 먼저 저장한 변경을 보존하고 나중 요청에 충돌 메시지를 보여줍니다. 수정 중인 텍스트를 복사한 뒤 목록을 다시 불러와 병합하세요.
- JSON을 Git에서 직접 수정한 경우 관리 작업본과 내용이 어긋나면 공개 반영을 거부합니다. 배포 전 관리자 작업본과 공개 JSON을 병합해야 합니다. 관리 작업본을 초기화할 때에는 작업본과 사진 파일, 키를 먼저 백업하세요.
- 각 저장도 Git 커밋입니다. Vercel에서는 위 ignored build 설정으로 작업본만 바뀐 커밋의 배포를 건너뛰며, 공개 반영 커밋은 빌드합니다.
- 현재는 모든 대기 변경을 함께 반영합니다. 항목별 반영이나 다중 운영자 권한은 포함하지 않습니다.

## 검증

```sh
npm test
npm run content:check
npm run lint
npm run typecheck
npm run build
npm run admin:check
# 토큰·저장소 읽기와 암호화 키 확인 (파일을 쓰거나 공개하지 않음)
npm run admin:check -- --remote
```

관리자 관련 단위 테스트는 권한·Origin 검증, 잘못된 입력, 작업본 분리, 수상 참조, 휴지통·복원, 암호화 위변조, 낡은 리비전 거부, GitHub의 단일 커밋/비강제 업데이트를 확인합니다. 외부 Google 로그인과 실제 GitHub 쓰기·호스팅 배포는 운영 계정 설정 후 별도로 확인해야 합니다.

2026-11-11 의존성 정리에서 사용하지 않는 SVG 빌드 로더를 제거하고, 나머지 호환 업데이트를 적용했습니다. CSS 선택자 파서와 TypeScript 검사기의 파일 매칭 라이브러리는 수정 버전을 해당 상위 패키지에 한정해 `overrides`로 지정했습니다. 전체 `npm audit` 경고는 0개입니다. 상위 패키지가 수정 버전을 직접 의존하게 되면 이 두 재정의를 제거하고 다시 검사하세요.

관리자 업로드 이미지 조회는 인증을 매 요청 확인한 뒤, 동일 설정에서 5초 동안 읽기 전용 작업본 조회를 공유합니다. 이미지 버퍼와 설정별 캐시 개수도 제한합니다. 저장·공개에는 캐시를 사용하지 않고 원격 리비전을 새로 확인하며, 반영 성공 시 이미지 조회 캐시를 폐기합니다.
