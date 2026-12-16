// Build the pure-TS frontend into www/ for Capacitor.
import { execFileSync } from "node:child_process";
import { copyFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
execFileSync(process.execPath, [join(here, "node_modules/typescript/bin/tsc")], {
  cwd: here,
  stdio: "inherit",
});
mkdirSync(join(here, "www"), { recursive: true });
for (const file of ["index.html", "style.css", "Vazirmatn-Regular.ttf"]) {
  copyFileSync(join(here, "src", file), join(here, "www", file));
}
console.log("Built www/");
