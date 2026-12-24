// Run from a package's folder before it builds: the version an SDK reports has to be the one it's published as.
// Usage: node ../../scripts/sdk-version.mjs src/client.ts
import { readFileSync } from "node:fs";

const { version } = JSON.parse(readFileSync("package.json", "utf8"));
const said = /SDK_VERSION = "([^"]+)"/.exec(readFileSync(process.argv[2], "utf8"))?.[1];
if (said !== version) {
  console.error(`${process.argv[2]} says SDK_VERSION is ${said}, but package.json is ${version}. Make them the same.`);
  process.exit(1);
}
