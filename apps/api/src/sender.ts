// Sending as the app's own address. Replies to email conversations normally come from hello@youasked.dev
// ("<App> via YouAsked"). Once a developer proves their domain, they come from their own support address
// instead ("Aden from Keep This Day" <hello@keepthisday.com>), so the customer sees a normal reply.
//
// Proof is two things, both in the developer's DNS:
//  1. Amazon SES DKIM records (three CNAMEs), so SES may send for the domain and mail passes DKIM.
//  2. A TXT record at _youasked.<domain> with this app's own proof. SES identities live in one shared
//     account, so DKIM alone would let any app send as a domain someone else verified; the TXT record ties
//     the domain to one app. The first app to prove a domain claims it (sender_domains).
import { AwsClient } from "aws4fetch";
import { connectLink, type Connect } from "./domain-connect";
import { newId } from "./lib";
import type { AppRow, Env } from "./types";

export type SenderRecord = { type: "CNAME" | "TXT"; name: string; value: string; ok: boolean };
export type SenderInfo = { address: string; domain: string; verified: boolean; records: SenderRecord[]; error?: string; connect?: Connect } | null;

const ADDRESS = /^[a-z0-9._%+-]{1,64}@([a-z0-9-]+\.)+[a-z]{2,}$/;

export function cleanSenderAddress(v: unknown): string | null {
  const s = String(v ?? "").trim().toLowerCase();
  return s.length <= 120 && ADDRESS.test(s) ? s : null;
}

const domainOf = (address: string) => address.split("@")[1] ?? "";

function ses(env: Env) {
  if (!env.SES_ACCESS_KEY_ID || !env.SES_SECRET_ACCESS_KEY) return null;
  const region = env.SES_REGION ?? "ap-southeast-1";
  return { aws: new AwsClient({ accessKeyId: env.SES_ACCESS_KEY_ID, secretAccessKey: env.SES_SECRET_ACCESS_KEY, service: "ses", region }), base: `https://email.${region}.amazonaws.com/v2/email/identities` };
}

/** The domain's SES identity, created when it doesn't exist yet. */
async function sesIdentity(env: Env, domain: string): Promise<{ tokens: string[]; sending: boolean } | { error: string }> {
  const s = ses(env);
  if (!s) return { error: "Sending isn't set up on this server." };
  let res = await s.aws.fetch(`${s.base}/${encodeURIComponent(domain)}`);
  if (res.status === 404) {
    res = await s.aws.fetch(s.base, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ EmailIdentity: domain }) });
    if (!res.ok) return { error: `Couldn't start verifying ${domain} (${res.status}).` };
    res = await s.aws.fetch(`${s.base}/${encodeURIComponent(domain)}`);
  }
  if (!res.ok) return { error: `Couldn't check ${domain} (${res.status}).` };
  const j = (await res.json()) as { VerifiedForSendingStatus?: boolean; DkimAttributes?: { Tokens?: string[] } };
  return { tokens: j.DkimAttributes?.Tokens ?? [], sending: Boolean(j.VerifiedForSendingStatus) };
}

/** TXT values at a name, through DNS over HTTPS. */
async function txt(name: string): Promise<string[]> {
  try {
    const res = await fetch(`https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(name)}&type=TXT`, { headers: { accept: "application/dns-json" } });
    const j = (await res.json()) as { Answer?: { data?: string }[] };
    return (j.Answer ?? []).map((x) => (x.data ?? "").replace(/^"|"$/g, "").replace(/"\s*"/g, ""));
  } catch {
    return [];
  }
}

async function cname(name: string): Promise<string | null> {
  try {
    const res = await fetch(`https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(name)}&type=CNAME`, { headers: { accept: "application/dns-json" } });
    const j = (await res.json()) as { Answer?: { data?: string }[] };
    return j.Answer?.[0]?.data?.replace(/\.$/, "").toLowerCase() ?? null;
  } catch {
    return null;
  }
}

/** Where the app's sender stands, checked live, with the DNS records still to add. Saves "verified" when both proofs pass. */
export async function checkSender(env: Env, a: AppRow): Promise<SenderInfo> {
  if (!a.email_from || !a.email_from_proof) return null;
  const domain = domainOf(a.email_from);
  const id = await sesIdentity(env, domain);
  if ("error" in id) return { address: a.email_from, domain, verified: Boolean(a.email_from_verified), records: [], error: id.error };
  const proof = `youasked-verify=${a.email_from_proof}`;
  const [have, ...dkim] = await Promise.all([txt(`_youasked.${domain}`), ...id.tokens.map((t) => cname(`${t}._domainkey.${domain}`))]);
  const records: SenderRecord[] = [
    ...id.tokens.map((t, i) => ({ type: "CNAME" as const, name: `${t}._domainkey.${domain}`, value: `${t}.dkim.amazonses.com`, ok: id.sending || dkim[i] === `${t}.dkim.amazonses.com` })),
    { type: "TXT", name: `_youasked.${domain}`, value: proof, ok: have.includes(proof) },
  ];
  const owner = await env.DB.prepare("SELECT app_id FROM sender_domains WHERE domain = ?").bind(domain).first<{ app_id: string }>();
  if (owner && owner.app_id !== a.id) return { address: a.email_from, domain, verified: false, records, error: `${domain} is already used by another app on YouAsked.` };
  const verified = id.sending && (records[records.length - 1].ok || owner?.app_id === a.id);
  if (verified && !owner) await env.DB.prepare("INSERT OR IGNORE INTO sender_domains (domain, app_id, created_at) VALUES (?, ?, ?)").bind(domain, a.id, Date.now()).run();
  if (verified !== Boolean(a.email_from_verified)) await env.DB.prepare("UPDATE apps SET email_from_verified = ? WHERE id = ?").bind(verified ? 1 : 0, a.id).run();
  // one click instead of four copied records, where the domain's DNS host supports it
  const dashboard = (env.DASHBOARD_URL ?? "https://app.youasked.dev").replace(/\/$/, "");
  const connect = verified || records.every((r) => r.ok)
    ? null
    : await connectLink(env, { domain, tokens: id.tokens, proof: a.email_from_proof, returnTo: `${dashboard}/a/${a.id}/settings?dns=back` });
  return { address: a.email_from, domain, verified, records, connect };
}

/** Start (or change) the app's sender address. Clearing it goes back to hello@youasked.dev. */
export async function setSender(env: Env, a: AppRow, address: string | null): Promise<AppRow> {
  if (!address) {
    await env.DB.prepare("UPDATE apps SET email_from = NULL, email_from_verified = 0 WHERE id = ?").bind(a.id).run();
    return { ...a, email_from: null, email_from_verified: 0 };
  }
  const proof = a.email_from_proof ?? newId("", 20).replace(/^_/, "");
  // a different address on a domain this app already proved stays verified
  const same = a.email_from && domainOf(a.email_from) === domainOf(address) ? (a.email_from_verified ?? 0) : 0;
  await env.DB.prepare("UPDATE apps SET email_from = ?, email_from_verified = ?, email_from_proof = ? WHERE id = ?").bind(address, same, proof, a.id).run();
  return { ...a, email_from: address, email_from_verified: same, email_from_proof: proof };
}

/** The address replies come from: the app's own once verified, else null (hello@youasked.dev). */
export const senderAddress = (a: Pick<AppRow, "email_from" | "email_from_verified">): string | null => (a.email_from && a.email_from_verified ? a.email_from : null);
