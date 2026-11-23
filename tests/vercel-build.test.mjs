import test from "node:test";
import assert from "node:assert/strict";
import { ignoredBuildExitCode } from "../scripts/vercel-ignore-build.mjs";

const env = { VERCEL_GIT_PREVIOUS_SHA: "a".repeat(40) };
test("Vercel skips only encrypted drafts since the last successful deployment", () => {
  assert.equal(
    ignoredBuildExitCode(env, (command, args) => {
      assert.equal(command, "git");
      assert.deepEqual(args, [
        "diff",
        "--name-only",
        "--no-renames",
        "-z",
        env.VERCEL_GIT_PREVIOUS_SHA,
        "HEAD",
      ]);
      return ".ludens-admin/workspace.enc\0.ludens-admin/media/aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee.enc\0";
    }),
    0,
  );
  for (const file of [
    "website/content/projects.json",
    "public/assets/admin/photo.webp",
    "src/app/page.tsx",
    "vercel.json",
    ".ludens-admin/other.enc",
  ]) {
    assert.equal(
      ignoredBuildExitCode(env, () => `.ludens-admin/workspace.enc\0${file}\0`),
      1,
    );
  }
});
test("Vercel builds when history is missing, unchanged, invalid or unreadable", () => {
  for (const previous of [undefined, "", "--bad-option", "0".repeat(40)]) {
    assert.equal(
      ignoredBuildExitCode({ VERCEL_GIT_PREVIOUS_SHA: previous }, () => {
        throw new Error("missing history");
      }),
      1,
    );
  }
  assert.equal(
    ignoredBuildExitCode(env, () => ""),
    1,
  );
  assert.equal(
    ignoredBuildExitCode(env, () => {
      throw new Error("shallow clone");
    }),
    1,
  );
});
