import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { expect, it } from "vitest";
import { buildEpub } from "@/lib/epub/build";
import { testArticle } from "@/lib/test-article";

const jar = process.env.EPUBCHECK_JAR;

// Run with: npm run epubcheck
it.skipIf(!jar)("passes EPUBCheck with no errors or warnings", { timeout: 60_000 }, () => {
  const folder = mkdtempSync(path.join(tmpdir(), "pinne-"));
  try {
    const file = path.join(folder, "test.epub");
    writeFileSync(file, buildEpub(testArticle));
    const result = spawnSync("java", ["-jar", jar!, "--failonwarnings", file], { encoding: "utf8" });
    expect(result.status, `${result.stdout}${result.stderr}`).toBe(0);
  } finally {
    rmSync(folder, { recursive: true });
  }
});
