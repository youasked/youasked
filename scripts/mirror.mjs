// Builds the small per-platform repositories from this one, for a release:
//   node scripts/mirror.mjs ios ../youasked-ios
//   node scripts/mirror.mjs react-native ../youasked-react-native
// It replaces the files in the target folder (a clone of that repository) and leaves its .git alone. Then commit, tag and push there.
// This repository stays the only place where the code is written.
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const [which, out] = process.argv.slice(2);
const MAIN = "https://github.com/youasked/youasked";
const from = (...p) => join(ROOT, ...p), to = (...p) => join(resolve(out), ...p);
const edit = (file, changes) => {
  let text = readFileSync(to(file), "utf8");
  for (const [a, b] of changes) {
    if (!text.includes(a)) throw new Error(`${file}: "${a.slice(0, 60)}" isn't there any more, so this script needs a look`);
    text = text.replaceAll(a, b);
  }
  writeFileSync(to(file), text);
};
const copy = (a, b, skip) => cpSync(from(a), to(b), { recursive: true, filter: (f) => !/(^|\/)(node_modules|dist|build|\.build|\.DS_Store)(\/|$)/.test(f.slice(from(a).length)) && !(skip && skip.test(f)) });
/** The packages are MIT; the root LICENSE also covers the server, which isn't in these copies. */
const licence = () => writeFileSync(to("LICENSE"), readFileSync(from("packages/react-native/LICENSE"), "utf8"));
const origin = (folder) => `\n## Where the code lives\n\nThis is a copy of [\`${folder}\`](${MAIN}/tree/master/${folder}), made for each release so the package is quick to download. Issues and pull requests are welcome [in the main repository](${MAIN}/issues).\n\nMIT licensed.\n`;

const MIRRORS = {
  ios() {
    copy("packages/swift/Sources", "Sources");
    copy("packages/swift/Tests", "Tests", /(LiveAPITests|SheetLookTests)\.swift$/); // one needs our server, the other is a look, not a test
    copy("packages/swift/Example", "Example");
    copy("packages/swift/README.md", "README.md");
    copy("packages/swift/media", "media");
    copy("Package.swift", "Package.swift");
    copy(".spi.yml", ".spi.yml");
    licence();
    writeFileSync(to(".gitignore"), ".DS_Store\n.build/\n.swiftpm/\nDerivedData/\n*.xcodeproj\nxcuserdata/\n");
    edit("Package.swift", [
      ["// SwiftPM only reads a Package.swift at the repo root, so this one points into packages/swift.\n", ""],
      [`${MAIN}\n`, `${MAIN}-ios\n`],
      ["packages/swift/Sources/YouAsked", "Sources/YouAsked"],
      ["packages/swift/Tests/YouAskedTests", "Tests/YouAskedTests"],
    ]);
    edit("Example/project.yml", [["path: ../../..", "path: .."]]);
    edit("README.md", [
      [`\`${MAIN}\``, `\`${MAIN}-ios\``],
      [`url: "${MAIN}"`, `url: "${MAIN}-ios"`],
      [`package: "youasked"`, `package: "youasked-ios"`],
      ["\nMIT licensed.\n", origin("packages/swift")],
    ]);
  },
  "react-native"() {
    for (const f of ["src", "example", "media", "README.md", "package.json", "tsconfig.json", "tsconfig.build.json"]) copy(`packages/react-native/${f}`, f, /web\/shots\.mjs$/);
    licence();
    writeFileSync(to(".gitignore"), ".DS_Store\nnode_modules/\ndist/\n.expo/\n");
    edit("package.json", [["node ../../scripts/sdk-version.mjs src/platform.ts && ", ""]]);
    edit("README.md", [["\nMIT licensed.\n", origin("packages/react-native")]]);
  },
};

if (!MIRRORS[which] || !out) throw new Error("usage: node scripts/mirror.mjs ios|react-native <folder>");
if (resolve(out).startsWith(ROOT + "/") || resolve(out) === ROOT) throw new Error("the target has to be outside this repository");
mkdirSync(resolve(out), { recursive: true });
const there = readdirSync(resolve(out)).filter((f) => f !== ".git");
if (there.length && !existsSync(to(".git"))) throw new Error(`${resolve(out)} has files and isn't a git clone, so nothing was replaced`);
for (const f of there) rmSync(to(f), { recursive: true });
MIRRORS[which]();
console.log(`${which}: ${readdirSync(resolve(out)).filter((f) => f !== ".git").join(", ")}`);
