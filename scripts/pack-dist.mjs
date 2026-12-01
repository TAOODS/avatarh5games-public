/**
 * 只打包 dist 内容到根目录 dist.zip，排除套娃 zip。
 * 用法：先有 dist（或 npm run pack = build + 本脚本）。
 */
import { execFileSync } from "node:child_process";
import { existsSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const distDir = join(root, "dist");
const outZip = join(root, "dist.zip");

if (!existsSync(distDir)) {
  console.error("[pack] 没有 dist，先 npm run build");
  process.exit(1);
}

for (const nested of ["assets.zip", "dist.zip"]) {
  const nestedPath = join(distDir, nested);
  if (existsSync(nestedPath)) {
    rmSync(nestedPath);
    console.log(`[pack] 去掉套娃 ${nested}`);
  }
}
if (existsSync(outZip)) {
  rmSync(outZip);
}

execFileSync(
  "powershell",
  ["-NoProfile", "-Command", `Compress-Archive -Path '${distDir}\\*' -DestinationPath '${outZip}' -Force`],
  { stdio: "inherit" },
);

console.log(`[pack] 写出 ${outZip}`);
