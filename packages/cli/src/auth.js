// Finds how a Next.js app already knows who is signed in, so the identity route `init` writes works as it is.
import path from "node:path";
import { exists, hasDependency, read } from "./project.js";

/**
 * How to read the signed-in user: import lines (with FILE standing for the app's own auth file) and the body of getCurrentUser().
 * @typedef {{ name: string, file: string | null, imports: string[], body: string[] }} Auth
 */

/** The first of these files (in the root or src/) whose code passes `test`. Returns the path without its extension. */
function find(/** @type {string} */ cwd, /** @type {string[]} */ names, /** @type {(code: string) => unknown} */ test) {
  for (const base of ["", "src/"]) {
    for (const n of names) {
      for (const ext of ["ts", "tsx", "js", "jsx", "mjs"]) {
        const abs = path.join(cwd, `${base}${n}.${ext}`);
        if (exists(abs) && test(read(abs))) return { rel: `${base}${n}`, code: read(abs) };
      }
    }
  }
  return null;
}

/** A Supabase server client the app exports, taking no arguments (the current Supabase guide's `createClient`). */
function clientExport(/** @type {string} */ code) {
  if (!code.includes("createServerClient")) return null;
  const made = [...code.matchAll(/export\s+(?:async\s+)?function\s+(\w+)\s*\(([^)]*)\)/g), ...code.matchAll(/export\s+const\s+(\w+)\s*=\s*(?:async\s*)?\(([^)]*)\)/g)];
  return made.find((m) => !m[2].trim() && /client|supabase/i.test(m[1]))?.[1] ?? null;
}

const AUTH_FILES = ["auth", "lib/auth", "server/auth", "server/auth/index", "lib/auth/index", "utils/auth", "app/lib/auth", "auth/index"];

const EMAIL_NOTE = ["// This library gives an email and not always an id, so the id is made from the email without showing it."];

/** @returns {Auth | null} null when we can't tell, so the developer fills it in. */
export function detectAuth(/** @type {import("./project.js").Project} */ p) {
  if (p.kind !== "next-app") return null;
  const has = (/** @type {string} */ n) => hasDependency(p, n);

  if (has("@clerk/nextjs")) {
    return {
      name: "Clerk",
      file: null,
      imports: ['import { auth } from "@clerk/nextjs/server";'],
      body: ["const { userId } = await auth();", "return userId ? { id: userId } : null;"],
    };
  }

  if (has("better-auth")) {
    const f = find(p.cwd, AUTH_FILES, (c) => /export\s+const\s+auth\s*=\s*betterAuth\(/.test(c));
    if (f) {
      return {
        name: "Better Auth",
        file: f.rel,
        imports: ['import { headers } from "next/headers";', 'import { auth } from "FILE";'],
        body: ["const session = await auth.api.getSession({ headers: await headers() });", "return session ? { id: session.user.id } : null;"],
      };
    }
  }

  if (has("next-auth")) {
    // Version 5 exports auth() from the app's own file.
    const v5 = find(p.cwd, AUTH_FILES, (c) => /NextAuth\(/.test(c) && /export\s+const\s*\{[^}]*\bauth\b|export\s*\{[^}]*\bauth\b|export\s+const\s+auth\b/.test(c));
    if (v5) {
      return {
        name: "Auth.js",
        file: v5.rel,
        imports: ['import { createHash } from "node:crypto";', 'import { auth } from "FILE";'],
        body: ["const user = (await auth())?.user;", ...EMAIL_NOTE, "const id = user?.id ?? (user?.email && createHash(\"sha256\").update(user.email).digest(\"hex\").slice(0, 32));", "return id ? { id } : null;"],
      };
    }
    const v4 = find(p.cwd, [...AUTH_FILES, "lib/authOptions", "lib/auth-options", "app/api/auth/[...nextauth]/route", "app/api/auth/[...nextauth]/options", "pages/api/auth/[...nextauth]"], (c) => /export\s+const\s+authOptions\b/.test(c));
    if (v4) {
      return {
        name: "NextAuth",
        file: v4.rel,
        imports: ['import { createHash } from "node:crypto";', 'import { getServerSession } from "next-auth";', 'import { authOptions } from "FILE";'],
        body: ["const email = (await getServerSession(authOptions))?.user?.email;", ...EMAIL_NOTE, "return email ? { id: createHash(\"sha256\").update(email).digest(\"hex\").slice(0, 32) } : null;"],
      };
    }
  }

  if (has("@supabase/ssr")) {
    const f = find(p.cwd, ["lib/supabase/server", "utils/supabase/server", "supabase/server", "app/lib/supabase/server", "app/utils/supabase/server", "lib/supabase-server", "lib/supabase"], clientExport);
    const fn = f && clientExport(f.code);
    if (f && fn) {
      return {
        name: "Supabase",
        file: f.rel,
        imports: [`import { ${fn} } from "FILE";`],
        body: [`const supabase = await ${fn}();`, "const { data } = await supabase.auth.getUser();", "return data.user ? { id: data.user.id } : null;"],
      };
    }
  }
  return null;
}
