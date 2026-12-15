// Two parts of the email inbox settings:
//  - "Reply from your own address": replies go out as "Aden from Acme" <hello@acme.com> once the domain's
//    DNS records are in (three DKIM records and one TXT record that ties the domain to this app).
//  - "Filtered": emails the spam check held back, with their text, and a way to bring each one back.
import { useEffect, useState } from "react";
import { appApi, type FilteredEmail, type Sender } from "../api";
import { navigate, useRoute } from "../router";
import { Button, CopyButton, Icon, timeAgo, useFail, useToast } from "../ui";

export function SenderSettings({ appId, appName, initial }: { appId: string; appName: string; initial: { address: string; verified: boolean } | null }) {
  const toast = useToast();
  const fail = useFail();
  const [sender, setSender] = useState<Sender>(initial ? { ...initial, domain: initial.address.split("@")[1], records: [] } : null);
  const [address, setAddress] = useState(initial?.address ?? "");
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState(!initial);

  const check = async (quiet = false) => {
    setBusy(true);
    try {
      const r = await appApi<{ sender: Sender }>(appId, "/app/sender");
      setSender(r.sender);
      if (!quiet) toast(r.sender?.verified ? "Verified. Replies now come from your address." : "Not verified yet. DNS changes can take a few minutes.");
    } catch (e) {
      fail(e);
    } finally {
      setBusy(false);
    }
  };
  const { path, query } = useRoute();
  // the DNS records are only known after a live check
  useEffect(() => {
    if (!initial) return;
    const back = query.get("dns") === "back";
    if (!back) { void check(true); return; }
    // Back from the DNS host's approval page. It doesn't say whether the records went in, so look for them;
    // new records can take a few seconds to show up.
    navigate(path, true);
    if (query.get("error")) {
      void check(true);
      toast("No records were added. You can add them yourself below.");
      return;
    }
    let tries = 0;
    const look = async (): Promise<void> => {
      setBusy(true);
      try {
        const r = await appApi<{ sender: Sender }>(appId, "/app/sender");
        setSender(r.sender);
        if (r.sender?.verified) return toast("Verified. Replies now come from your address.");
        if (++tries < 4) { setTimeout(() => void look(), 5000); return; }
        toast("The records are added. Verifying can take a few more minutes, then press Check again.");
      } catch (e) {
        fail(e);
      } finally {
        setBusy(false);
      }
    };
    void look();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const save = async (next: string | null) => {
    setBusy(true);
    try {
      const r = await appApi<{ sender: Sender }>(appId, "/app/sender", { method: "PUT", body: { address: next } });
      setSender(r.sender);
      setEditing(!r.sender);
      if (!next) setAddress("");
      toast(next ? (r.sender?.verified ? "Saved. Replies come from your address." : "Saved. Add the DNS records below to finish.") : `Replies come from “${appName} via YouAsked” again.`);
    } catch (e) {
      fail(e);
    } finally {
      setBusy(false);
    }
  };

  const pending = sender && !sender.verified;
  return (
    <div className="ei-sender">
      <div className="ei-head">
        <div className="ei-label">Reply from your own address</div>
        {sender && (
          <div className={`ei-status ${sender.verified ? "ok" : "wait"}`}>
            <span className="pulse" />
            {sender.verified ? "Verified" : "Waiting for DNS"}
          </div>
        )}
      </div>
      <p className="muted small">
        {sender?.verified
          ? <>Replies go out from <b>{sender.address}</b>, signed by whoever replied, like “Aden from {appName}”. Their answers still come back here.</>
          : <>Replies go out as “{appName} via YouAsked” until you verify an address on your own domain. Then they come from it, like a normal email from you.</>}
      </p>
      {pending && !editing && sender.connect && (
        <div className="ei-connect">
          <a className="btn btn-primary btn-sm" href={sender.connect.url}>Add the records with {sender.connect.host}</a>
          <span className="muted small">You approve it on {sender.connect.host}, then come straight back here. Your current email keeps working.</span>
        </div>
      )}
      {editing || !sender ? (
        <form className="row ei-sender-form" onSubmit={(e) => { e.preventDefault(); void save(address.trim()); }}>
          <input className="input" type="email" inputMode="email" aria-label="Your support address" placeholder="hello@yourapp.com" value={address} maxLength={120} onChange={(e) => setAddress(e.target.value)} />
          <Button type="submit" size="sm" disabled={busy || !address.trim()}>Save</Button>
          {sender && <Button kind="quiet" size="sm" type="button" onClick={() => { setEditing(false); setAddress(sender.address); }}>Cancel</Button>}
        </form>
      ) : (
        <div className="row">
          {pending && <Button size="sm" disabled={busy} onClick={() => check()}><Icon name="refresh" size={14} /> Check again</Button>}
          <Button kind="quiet" size="sm" onClick={() => setEditing(true)}>Change address</Button>
          <Button kind="quiet" size="sm" disabled={busy} onClick={() => save(null)}>Stop using it</Button>
        </div>
      )}
      {sender?.error && <p className="ei-sender-error small">{sender.error}</p>}
      {pending && sender.records.length > 0 && (
        <>
          <p className="muted small">
            {sender.connect
              ? "Or add them yourself:"
              : "Add these records where your domain's DNS is managed (Cloudflare, Namecheap, GoDaddy, Vercel…). Your current email keeps working."}
          </p>
          <div className="ei-records" role="table" aria-label="DNS records to add">
            {sender.records.map((rec) => (
              <div key={rec.name} className="ei-record" role="row" data-ok={rec.ok || undefined}>
                <span className="ei-record-type" role="cell">{rec.type}</span>
                <span className="ei-record-kv" role="cell">
                  <span><small>Name</small><code>{rec.name}</code><CopyButton text={rec.name} /></span>
                  <span><small>Value</small><code>{rec.value}</code><CopyButton text={rec.value} /></span>
                </span>
                <span className="ei-record-ok" role="cell" aria-label={rec.ok ? "Found" : "Not found yet"}>{rec.ok ? <Icon name="check" size={15} /> : null}</span>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

export function FilteredEmails({ appId }: { appId: string }) {
  const toast = useToast();
  const fail = useFail();
  const [emails, setEmails] = useState<FilteredEmail[] | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  useEffect(() => {
    appApi<{ emails: FilteredEmail[] }>(appId, "/app/inbound/filtered").then((r) => setEmails(r.emails)).catch(() => setEmails([]));
  }, [appId]);
  if (!emails?.length) return null;

  const restore = async (e: FilteredEmail) => {
    setBusy(e.id);
    try {
      await appApi(appId, `/app/inbound/${e.id}/restore`, { method: "POST" });
      setEmails((list) => (list ?? []).filter((x) => x.id !== e.id));
      toast(`Brought back the email from ${e.from}. It's in your conversations now.`);
    } catch (err) {
      fail(err);
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="ei-filtered">
      <div className="ei-label">Filtered as spam · {emails.length}</div>
      <p className="muted small">These looked like spam, so they didn't become conversations. If one is from a real person, bring it back.</p>
      <ul className="ei-filtered-list">
        {emails.map((e) => (
          <li key={e.id}>
            <button type="button" className="ei-filtered-row" aria-expanded={open === e.id} onClick={() => setOpen(open === e.id ? null : e.id)}>
              <span className="grow"><b>{e.subject || "(no subject)"}</b><small>{e.from} · {timeAgo(e.at)}</small></span>
              <Icon name={open === e.id ? "up" : "down"} size={15} />
            </button>
            {open === e.id && (
              <div className="ei-filtered-body">
                <p>{e.body}</p>
                <Button size="sm" disabled={busy === e.id} onClick={() => restore(e)}>Not spam, bring it back</Button>
              </div>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
