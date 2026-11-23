import { execFileSync } from "node:child_process";
import { pathToFileURL } from "node:url";

// Vercel: 0 skips deployment; 1 proceeds with the build.
export function ignoredBuildExitCode(env = process.env, git = execFileSync) {
  const previous = env.VERCEL_GIT_PREVIOUS_SHA;
  if (!previous || !/^[a-f\d]{40,64}$/i.test(previous)) return 1;
  try {
    // HEAD^ is unsafe: a push can include a public change followed by a draft.
    // Compare all changes since the last successful deployment instead.
    const output = git(
      "git",
      ["diff", "--name-only", "--no-renames", "-z", previous, "HEAD"],
      {
        encoding: "utf8",
        stdio: ["ignore", "pipe", "pipe"],
        timeout: 10000,
      },
    );
    const files = output.split("\0").filter(Boolean);
    return files.length > 0 &&
      files.every((file) =>
        file === ".ludens-admin/workspace.enc" || /^\.ludens-admin\/media\/[a-f0-9-]+\.enc$/.test(file)
      )
      ? 0
      : 1;
  } catch {
    // Initial builds, shallow/missing history and Git errors must still build.
    return 1;
  }
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const code = ignoredBuildExitCode();
  console.log(
    code === 0
      ? "Encrypted workspace only: skipping deployment."
      : "Building public site.",
  );
  process.exitCode = code;
}
