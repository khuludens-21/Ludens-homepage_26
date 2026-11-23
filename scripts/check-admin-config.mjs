import { createRequire } from "node:module";
import { GitHubStore, contentFiles } from "../website/lib/admin-storage.mjs";
import { ADMIN_EMAIL } from "../website/lib/admin-security.mjs";

// Match next start's env-file priority without printing credential values.
const require = createRequire(import.meta.url);
const requireNext = createRequire(require.resolve("next/package.json"));
process.env.NODE_ENV = "production";
requireNext("@next/env").loadEnvConfig(process.cwd(), false);
const env = process.env;
const problems = [];
for (const name of [
  "AUTH_URL",
  "AUTH_GOOGLE_ID",
  "AUTH_GOOGLE_SECRET",
  "AUTH_SECRET",
  "ADMIN_CONTENT_KEY",
  "ADMIN_GITHUB_REPOSITORY",
  "ADMIN_GITHUB_BRANCH",
  "ADMIN_GITHUB_TOKEN",
]) {
  if (!env[name]?.trim()) problems.push(`${name}: 미설정`);
}
if (env.AUTH_URL !== "https://khuludens.com")
  problems.push("AUTH_URL: https://khuludens.com 으로 설정하세요");
for (const name of ["AUTH_SECRET", "ADMIN_CONTENT_KEY"]) {
  if (env[name] && env[name].length < 32)
    problems.push(`${name}: 32자 이상 필요`);
}
if (env.AUTH_SECRET && env.AUTH_SECRET === env.ADMIN_CONTENT_KEY)
  problems.push("세션 키와 콘텐츠 암호화 키는 서로 달라야 합니다");
if (
  env.AUTH_GOOGLE_ID &&
  !env.AUTH_GOOGLE_ID.endsWith(".apps.googleusercontent.com")
)
  problems.push("AUTH_GOOGLE_ID: Google 웹 클라이언트 ID를 확인하세요");
console.log(`관리자: ${ADMIN_EMAIL}`);
console.log("콜백: https://khuludens.com/api/auth/callback/google");
if (problems.length) {
  console.error(problems.join("\n"));
  process.exitCode = 1;
} else if (process.argv.includes("--remote")) {
  try {
    const store = new GitHubStore({
      repository: env.ADMIN_GITHUB_REPOSITORY,
      branch: env.ADMIN_GITHUB_BRANCH,
      token: env.ADMIN_GITHUB_TOKEN,
      key: env.ADMIN_CONTENT_KEY,
    });
    const head = await store.api(
      `/git/ref/heads/${encodeURIComponent(env.ADMIN_GITHUB_BRANCH)}`,
    );
    console.log("GitHub 토큰 인증·저장소·브랜치 읽기 확인 완료.");
    const commit = await store.api(`/git/commits/${head.object.sha}`);
    const tree = await store.api(`/git/trees/${commit.tree.sha}?recursive=1`);
    if (tree.truncated) throw new Error("Incomplete repository tree");
    const paths = new Set(
      tree.tree
        .filter((entry) => entry.type === "blob")
        .map((entry) => entry.path),
    );
    const missing = Object.values(contentFiles)
      .map((file) => `website/content/${file}.json`)
      .filter((file) => !paths.has(file));
    if (missing.length) {
      console.error(
        "새 사이트의 콘텐츠 파일이 GitHub에 아직 없습니다. 현재 소스를 커밋·업로드한 뒤 다시 검사하세요.",
      );
      console.error(missing.join("\n"));
      process.exitCode = 1;
    } else {
      const snapshot = await store.read();
      console.log(
        `저장소 읽기·콘텐츠·작업본 복호화 확인: ${snapshot.state.items.length}개 기록`,
      );
      console.log(
        "읽기 검증만 수행했습니다. 실제 쓰기 권한과 배포는 시험 공개로 확인하세요.",
      );
    }
  } catch {
    console.error("저장소 검증 실패: 토큰 권한·브랜치·암호화 키를 확인하세요.");
    process.exitCode = 1;
  }
} else {
  console.log(
    "필수 환경 변수 형식 확인 완료. --remote 옵션으로 저장소 읽기도 확인할 수 있습니다.",
  );
}
