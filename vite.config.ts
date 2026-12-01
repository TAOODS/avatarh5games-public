import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

const configDir = dirname(fileURLToPath(import.meta.url));

/**
 * 读 package.json 的发布号。
 * @returns semver；读失败为 0.0.0。
 * 版本条分别显示发布版本和本次构建号。
 */
function readPkgVersion(): string {
  try {
    const raw = readFileSync(join(configDir, "package.json"), "utf8");
    const parsed = JSON.parse(raw) as { version?: unknown };
    return typeof parsed.version === "string" && parsed.version.trim() ? parsed.version.trim() : "0.0.0";
  } catch (error) {
    console.error("[vite] 读 package.json version 失败", error);
    return "0.0.0";
  }
}

/**
 * 当前 git 短 hash。
 * @returns 7 位左右；无仓库为 nogit。
 */
function readGitShort(): string {
  try {
    const hash = execSync("git rev-parse --short HEAD", { cwd: configDir, encoding: "utf8" }).trim();
    return hash || "nogit";
  } catch (error) {
    console.error("[vite] 读 git hash 失败", error);
    return "nogit";
  }
}

/**
 * 本地打包时刻 YYYYMMDD-HHmm，每次 build 都会变。
 * @returns 构建时间片。
 */
function formatBuildTime(): string {
  const now = new Date();
  const pad = (n: number): string => String(n).padStart(2, "0");
  return `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}`;
}

export default defineConfig({
  plugins: [react()],
  base: "./",
  define: {
    __APP_VERSION__: JSON.stringify(readPkgVersion()),
    __BUILD_ID__: JSON.stringify(`${formatBuildTime()}-${readGitShort()}`),
  },
});
