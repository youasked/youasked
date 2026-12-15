# Domain Connect template

`youasked.dev.email.json` is the record set behind "Add the records for me" in the email inbox settings
(`apps/api/src/domain-connect.ts`). It is published in the public Domain-Connect/Templates repo and each
DNS host onboards it separately; the dashboard only offers the button where the host says it supports it.

- Links are signed with `DC_PRIVATE_KEY` (Worker secret, RSA 2048, PKCS#8). The public half is published as
  TXT records at `_dck1.youasked.dev` (`p=<n>,a=RS256,d=<base64 chunk>`).
- Cloudflare onboarding: after the template PR is merged, email domain-connect@cloudflare.com with the
  template link, the key domain (`_dck1.youasked.dev`), the logo, and the default proxy status (DNS only).
- Change a record here = bump `version`, open a new PR; Cloudflare picks updates up automatically.
