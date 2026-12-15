// node test/domain-connect.mjs — the one-click DNS link (src/domain-connect.ts) against a fake DNS host.
// Checks discovery (zone + subdomain host), the "template not supported" fallback, and that the signature
// covers exactly the query before &key= and verifies with the public key.
import { build } from "esbuild";
import { generateKeyPairSync, createVerify } from "node:crypto";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const dir = mkdtempSync(join(tmpdir(), "dc-"));
await build({ entryPoints: [new URL("../src/domain-connect.ts", import.meta.url).pathname], bundle: true, platform: "node", format: "esm", outfile: join(dir, "dc.mjs"), logLevel: "error" });
const { connectLink } = await import(join(dir, "dc.mjs"));

const { privateKey, publicKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
const env = { DC_PRIVATE_KEY: privateKey.export({ type: "pkcs8", format: "pem" }) };

let supported = true;
const seen = [];
globalThis.fetch = async (url) => {
  url = String(url);
  seen.push(url);
  const json = (b, status = 200) => new Response(JSON.stringify(b), { status });
  if (url.includes("dns-query")) {
    const name = new URL(url).searchParams.get("name");
    return json(name === "_domainconnect.acme.com" ? { Answer: [{ type: 16, data: '"api.cloudflare.com/client/v4/dns/domainconnect"' }] } : {});
  }
  if (url.endsWith("/v2/acme.com/settings")) return json({ providerId: "cloudflare.com", providerName: "cloudflare", providerDisplayName: "Cloudflare", urlSyncUX: "https://dash.cloudflare.com/domainconnect", urlAPI: "https://api.cloudflare.com/client/v4/dns/domainconnect" });
  if (url.includes("/domainTemplates/providers/youasked.dev/services/email")) return json({}, supported ? 200 : 404);
  return json({}, 404);
};

const o = { domain: "mail.acme.com", tokens: ["aaa", "bbb", "ccc"], proof: "p r00f", returnTo: "https://app.youasked.dev/a/app_1/settings?dns=back" };
const c = await connectLink(env, o);
assert.ok(c, "link when the host supports the template");
assert.equal(c.host, "Cloudflare");
const u = new URL(c.url);
assert.equal(u.origin + u.pathname, "https://dash.cloudflare.com/domainconnect/v2/domainTemplates/providers/youasked.dev/services/email/apply");
const p = u.searchParams;
assert.equal(p.get("domain"), "acme.com");
assert.equal(p.get("host"), "mail");
assert.deepEqual([p.get("t1"), p.get("t2"), p.get("t3"), p.get("proof")], ["aaa", "bbb", "ccc", "p r00f"]);
assert.equal(p.get("redirect_uri"), o.returnTo);
assert.equal(p.get("key"), "_dck1");
assert.ok(c.url.split("?")[1].split("&").pop().startsWith("sig="), "sig is the last parameter");
const signed = c.url.split("?")[1].split("&key=")[0];
const v = createVerify("RSA-SHA256");
v.update(signed);
assert.ok(v.verify(publicKey, p.get("sig"), "base64"), "signature verifies over the query before key/sig");

// apex domain: no host parameter
const apex = await connectLink(env, { ...o, domain: "acme.com" });
assert.equal(new URL(apex.url).searchParams.get("host"), null);

// host without our template, no key, or no Domain Connect at all → no button
supported = false;
assert.equal(await connectLink(env, o), null);
supported = true;
assert.equal(await connectLink({}, o), null);
assert.equal(await connectLink(env, { ...o, domain: "other.org" }), null);
assert.equal(await connectLink(env, { ...o, tokens: ["a"] }), null);

writeFileSync(join(dir, "ok"), "");
console.log("domain-connect: all checks passed");
