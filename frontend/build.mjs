// Cross-platform frontend build (Windows cmd has no cp).
import { execFileSync } from "node:child_process";
import { copyFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
execFileSync(process.execPath, [join(here, "node_modules/typescript/bin/tsc")], {
  cwd: here,
  stdio: "inherit",
});
mkdirSync(join(here, "dist"), { recursive: true });
for (const [src, dst] of [
  ["index.html", "dist/index.html"],
  ["src/style.css", "dist/style.css"],
  ["src/assets/Vazirmatn-Regular.ttf", "dist/Vazirmatn-Regular.ttf"],
  ["src/assets/app_fa.arb", "dist/app_fa.arb"],
  ["src/assets/app_en.arb", "dist/app_en.arb"],
]) {
  copyFileSync(join(here, src), join(here, dst));
}
