// One-click DNS setup through Domain Connect (https://www.domainconnect.org).
//
// Many DNS hosts (Cloudflare, GoDaddy, IONOS, Squarespace…) can add a published set of records after the
// domain owner approves it on the host's own page. Our set is domain-connect/youasked.dev.email.json: the three
// SES DKIM CNAMEs and the _youasked TXT proof. We send the developer to the host's "apply" page with this
// app's values filled in and the request signed, and they land back on their settings page.
//
// Nothing here is assumed to work: the button only shows when the domain's DNS host says it supports our
// template (each host onboards it separately). Everyone else adds the records by hand, as before.
import type { Env } from "./types";

export const DC_PROVIDER = "youasked.dev";
export const DC_SERVICE = "email";
/** TXT records at <DC_KEY_HOST>.youasked.dev hold the public half of DC_PRIVATE_KEY. */
const DC_KEY_HOST = "_dck1";

export type Connect = { url: string; host: string } | null;

async function get(url: string, accept = "application/json"): Promise<Response | null> {
  try {
    return await fetch(url, { headers: { accept }, signal: AbortSignal.timeout(4000) });
  } catch {
    return null;
  }
}

/** The zone that holds the domain (and the label in front of it, for a subdomain) plus its Domain Connect API. */
async function discover(domain: string): Promise<{ zone: string; host: string; api: string } | null> {
  const labels = domain.split(".");
  for (let i = 0; i <= labels.length - 2; i++) {
    const zone = labels.slice(i).join(".");
    const res = await get(`https://cloudflare-dns.com/dns-query?name=_domainconnect.${zone}&type=TXT`, "application/dns-json");
    const j = res?.ok ? ((await res.json()) as { Answer?: { type?: number; data?: string }[] }) : null;
    const api = j?.Answer?.find((a) => a.type === 16)?.data?.replace(/"/g, "").trim();
    if (api) return /^[a-z0-9.-]+(\/[\w./-]*)?$/i.test(api) ? { zone, host: labels.slice(0, i).join("."), api: api.replace(/\/$/, "") } : null;
  }
  return null;
}

async function sign(env: Env, text: string): Promise<string | null> {
  const pem = env.DC_PRIVATE_KEY;
  if (!pem) return null;
  try {
    const der = Uint8Array.from(atob(pem.replace(/-----[^-]+-----|\s/g, "")), (c) => c.charCodeAt(0));
    const key = await crypto.subtle.importKey("pkcs8", der, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["sign"]);
    const sig = new Uint8Array(await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, new TextEncoder().encode(text)));
    return btoa(String.fromCharCode(...sig));
  } catch {
    return null;
  }
}

/**
 * The signed link that adds this app's sender records at the domain's DNS host, or null when the host
 * doesn't support our template (or signing isn't set up on this server).
 */
export async function connectLink(
  env: Env,
  o: { domain: string; tokens: string[]; proof: string; returnTo: string },
): Promise<Connect> {
  if (!env.DC_PRIVATE_KEY || o.tokens.length !== 3) return null;
  const found = await discover(o.domain);
  if (!found) return null;
  const settings = await get(`https://${found.api}/v2/${found.zone}/settings`);
  if (!settings?.ok) return null;
  const s = (await settings.json()) as { providerName?: string; providerDisplayName?: string; urlSyncUX?: string; urlAPI?: string };
  if (!s.urlSyncUX || !s.urlAPI || !/^https:\/\//.test(s.urlSyncUX) || !/^https:\/\//.test(s.urlAPI)) return null;
  const supported = await get(`${s.urlAPI.replace(/\/$/, "")}/v2/domainTemplates/providers/${DC_PROVIDER}/services/${DC_SERVICE}`);
  if (!supported?.ok) return null;

  // Every value URL-encoded before signing; key and sig go last, sig at the very end (Cloudflare requires it).
  const params: [string, string][] = [
    ["domain", found.zone],
    ...(found.host ? ([["host", found.host]] as [string, string][]) : []),
    ["t1", o.tokens[0]],
    ["t2", o.tokens[1]],
    ["t3", o.tokens[2]],
    ["proof", o.proof],
    ["redirect_uri", o.returnTo],
  ];
  const query = params.map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join("&");
  const sig = await sign(env, query);
  if (!sig) return null;
  const url = `${s.urlSyncUX.replace(/\/$/, "")}/v2/domainTemplates/providers/${DC_PROVIDER}/services/${DC_SERVICE}/apply?${query}&key=${DC_KEY_HOST}&sig=${encodeURIComponent(sig)}`;
  return { url, host: s.providerDisplayName || s.providerName || "your DNS host" };
}
