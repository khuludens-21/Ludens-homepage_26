import { readdir, readFile } from "node:fs/promises";
import path from "node:path";

async function traceFiles(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const files = await Promise.all(
    entries.map((entry) => {
      const file = path.join(directory, entry.name);
      return entry.isDirectory()
        ? traceFiles(file)
        : file.endsWith(".nft.json")
          ? [file]
          : [];
    }),
  );
  return files.flat();
}

const traces = await traceFiles(path.resolve(".next/server"));
if (!traces.length)
  throw new Error("No production server traces found; run next build first.");
const privateFile =
  /(?:^|[/\\])(?:\.ludens-admin|\.git|\.env[^/\\]*)(?:$|[/\\])/;
let failed = false;
for (const trace of traces) {
  const { files } = JSON.parse(await readFile(trace, "utf8"));
  if (files.some((file) => privateFile.test(file))) {
    console.error(
      `Private local files included in deployment trace: ${path.relative(process.cwd(), trace)}`,
    );
    failed = true;
  }
}
if (failed) process.exitCode = 1;
else
  console.log(
    `Deployment privacy check passed: ${traces.length} server traces contain no local drafts, env files or Git metadata.`,
  );
