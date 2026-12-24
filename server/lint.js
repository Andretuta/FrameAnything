import { globSync } from "node:fs";
import { execFileSync } from "node:child_process";

for (const arquivo of ["server.js", ...globSync("server/**/*.js"), "shared/adsEngine.js", ...globSync("interface/src/studio/*.js")]) {
  execFileSync(process.execPath, ["--check", arquivo], { stdio: "inherit", windowsHide: true });
}
