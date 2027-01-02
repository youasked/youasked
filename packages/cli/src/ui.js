// Terminal output and prompts with no dependencies. Colours respect NO_COLOR and non-TTY output.
import readline from "node:readline/promises";

const color = !process.env.NO_COLOR && process.env.TERM !== "dumb" && (process.stdout.isTTY || process.env.FORCE_COLOR);
const wrap = (open, close) => (/** @type {string} */ s) => (color ? `\x1b[${open}m${s}\x1b[${close}m` : s);

export const bold = wrap(1, 22);
export const dim = wrap(2, 22);
export const red = wrap(31, 39);
export const green = wrap(32, 39);
export const yellow = wrap(33, 39);
export const cyan = wrap(36, 39);

let ownKey = "";
/** The app's own publishable key is made to be public, so the code we print for pasting can carry it. */
export const showKey = (/** @type {string} */ key) => (ownKey = key.startsWith("ya_pub_") ? key : "");

// A diff or error can include a key copied from user code. Those stay out of the terminal.
export const say = (/** @type {string} */ s = "") => console.log(s.replace(/ya_(?:pub|sec)_[\w-]+/g, (key) => (key === ownKey ? key : "[redacted]")));
export const ok = (/** @type {string} */ s) => say(`  ${green("✓")} ${s}`);
export const warn = (/** @type {string} */ s) => say(`  ${yellow("!")} ${s}`);
export const bad = (/** @type {string} */ s) => say(`  ${red("✗")} ${s}`);
export const step = (/** @type {string} */ s) => say(`\n${bold(s)}`);

/** A list of names, cut short when it's a long one. */
export const some = (/** @type {string[]} */ names, max = 5) => (names.length > max ? `${names.slice(0, max).join(", ")} and ${names.length - max} more` : names.join(", "));

/** Prints a block of code the user should paste somewhere, indented and dimmed in the margin. */
export function codeBlock(/** @type {string} */ code) {
  for (const line of code.replace(/\n$/, "").split("\n")) say(`    ${dim("│")} ${line}`);
}

/**
 * What was piped in, or "" when nobody is there. Coding agents often leave the pipe open and never write to it, so
 * waiting for its end would hang for good.
 */
function readPiped(wait = 600) {
  return new Promise((/** @type {(text: string) => void} */ done) => {
    const { stdin } = process;
    /** @type {Buffer[]} */
    const chunks = [];
    const end = () => {
      clearTimeout(quiet);
      stdin.removeAllListeners("data").removeAllListeners("end").removeAllListeners("error");
      stdin.pause();
      stdin.unref?.();
      done(Buffer.concat(chunks).toString("utf8"));
    };
    const quiet = setTimeout(end, wait);
    stdin.on("data", (c) => {
      clearTimeout(quiet);
      chunks.push(Buffer.from(c));
    });
    stdin.on("end", end).on("error", end);
  });
}

/**
 * Prompts that fall back to their default with --yes (or when there is nobody to answer).
 * @param {{ yes: boolean }} opts
 */
export function makePrompter({ yes }) {
  /** @type {readline.Interface | null} */
  let rl = null;
  /** @type {string[] | null} */
  let piped = null;
  /** @param {string} q */
  const raw = async (q) => {
    // Piped input (scripts, CI): read every line up front, readline loses lines when stdin ends early.
    if (!process.stdin.isTTY) {
      piped ??= (await readPiped()).split(/\r?\n/);
      const a = (piped.shift() ?? "").trim();
      say(`${q}${a}`);
      return a;
    }
    rl ??= readline.createInterface({ input: process.stdin, output: process.stdout });
    try {
      return (await rl.question(q)).trim();
    } catch {
      return "";
    }
  };

  return {
    /** @param {string} q @param {string} def */
    async text(q, def) {
      if (yes) return def;
      const a = await raw(`  ${q} ${dim(`(${def})`)} `);
      return a || def;
    },
    /** @param {string} q @param {boolean} def */
    async confirm(q, def) {
      if (yes) return def;
      const a = (await raw(`  ${q} ${dim(def ? "[Y/n]" : "[y/N]")} `)).toLowerCase();
      if (!a) return def;
      return a.startsWith("y");
    },
    /**
     * Pick one. Answer with its number; Enter keeps the default. `chosen` is false when nobody was there to answer.
     * @template {string} K
     * @param {string} q
     * @param {{ key: K, label: string, hint?: string }[]} options
     * @param {K} def
     * @returns {Promise<{ key: K, chosen: boolean }>}
     */
    async one(q, options, def) {
      if (yes) return { key: def, chosen: false };
      say(`  ${q}`);
      options.forEach((o, i) => say(`    ${o.key === def ? green("●") : dim("○")} ${i + 1}. ${o.label}${o.hint ? dim(`  ${o.hint}`) : ""}`));
      const a = await raw(`  Pick a number ${dim("(Enter for the ● one)")} `);
      const picked = options[Number(a) - 1]?.key ?? options.find((o) => a && o.label.toLowerCase().startsWith(a.toLowerCase()))?.key;
      if (a && !picked) say(`  ${yellow("!")} "${a}" isn't one of the numbers, so this takes the ${green("●")} one: ${options.find((o) => o.key === def)?.label.toLowerCase()}.`);
      // Enter in a terminal is an answer. Nothing on a pipe means nobody saw the question.
      return { key: picked ?? def, chosen: Boolean(picked) || Boolean(process.stdin.isTTY) };
    },
    /**
     * Numbered multi-select. Answer with numbers like "1,3"; Enter keeps the defaults.
     * @template {string} K
     * @param {string} q
     * @param {{ key: K, label: string, hint?: string }[]} options
     * @param {K[]} defaults
     * @returns {Promise<K[]>}
     */
    async multi(q, options, defaults) {
      if (yes) return defaults;
      say(`  ${q}`);
      options.forEach((o, i) => {
        const on = defaults.includes(o.key);
        say(`    ${on ? green("●") : dim("○")} ${i + 1}. ${o.label}${o.hint ? dim(`  ${o.hint}`) : ""}`);
      });
      const a = await raw(`  Pick numbers, comma separated ${dim("(Enter for the ● ones, 0 for none)")} `);
      if (!a) return defaults;
      if (a === "0") return [];
      const picked = a
        .split(/[\s,]+/)
        .map((n) => options[Number(n) - 1]?.key)
        .filter((k) => k !== undefined);
      // "y" or a slip of the finger isn't "none": that would leave an app with no button, and nobody would say so.
      if (!picked.length) {
        say(`  ${yellow("!")} "${a}" isn't one of the numbers, so this adds the ${green("●")} one: ${options.filter((o) => defaults.includes(o.key)).map((o) => o.label.toLowerCase()).join(", ")}. For none, answer 0.`);
        return defaults;
      }
      return /** @type {K[]} */ (picked);
    },
    close() {
      rl?.close();
    },
  };
}

/** What an edit took away and put in, line by line and in order. */
export function showDiff(/** @type {string} */ before, /** @type {string} */ after) {
  const a = before.split(/\r?\n/);
  const b = after.split(/\r?\n/);
  // Most of a file stays as it is, at both ends.
  while (a.length && b.length && a[0] === b[0]) a.shift(), b.shift();
  while (a.length && b.length && a[a.length - 1] === b[b.length - 1]) a.pop(), b.pop();
  // How many lines the rest of each still has in common, from any place on.
  const same = a.map(() => new Uint16Array(b.length + 1)).concat(new Uint16Array(b.length + 1));
  for (let i = a.length - 1; i >= 0; i--) for (let j = b.length - 1; j >= 0; j--) same[i][j] = a[i] === b[j] ? same[i + 1][j + 1] + 1 : Math.max(same[i + 1][j], same[i][j + 1]);
  for (let i = 0, j = 0; i < a.length || j < b.length; ) {
    if (i < a.length && j < b.length && a[i] === b[j]) i++, j++;
    else if (i < a.length && (j === b.length || same[i + 1][j] >= same[i][j + 1])) {
      if (a[i].trim()) say(`      ${red(`- ${a[i]}`)}`);
      i++;
    } else {
      if (b[j].trim()) say(`      ${green(`+ ${b[j]}`)}`);
      j++;
    }
  }
}
