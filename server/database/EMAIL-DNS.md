# Dream Voyager — Email DNS: SPF / DKIM / DMARC (checklist 21)

**Status: unverified.** DNS lookups from the build sandbox returned
empty for SPF/DKIM/DMARC/MX (may be sandbox DNS limits) — no records
are assumed to exist or not exist. Verify in cPanel first:
**cPanel → Email Deliverability** shows the current SPF/DKIM status
for dreamvoyagerg.com and can install/repair the records it manages.
Only add records manually in **Zone Editor** if Deliverability cannot.

Sender: `noreply@dreamvoyagerg.com` via cPanel SMTP (preferred), with
Resend as fallback. `info@dreamvoyagerg.com` receives DMARC reports.

## 1. SPF (TXT on the root domain)

Use the exact record cPanel Email Deliverability generates — it embeds
this server's IP/hostname, which must not be guessed. Shape:

```
dreamvoyagerg.com.  TXT  "v=spf1 +a +mx +ip4:<SERVER-IP-FROM-CPANEL> ~all"
```

- `~all` (softfail) while verifying; tighten to `-all` only after
  confirming no other legitimate sender exists.
- If Resend is actually used as a sender, its records are separate:
  Resend issues DKIM/SPF on a `send.` subdomain from its dashboard —
  add exactly what the Resend domain page shows, do not merge guesses
  into the root SPF. One SPF TXT record per hostname, never two.

## 2. DKIM

cPanel → Email Deliverability → **Enable DKIM** (or "Install" the
suggested record). cPanel generates a selector record like:

```
default._domainkey.dreamvoyagerg.com.  TXT  "v=DKIM1; k=rsa; p=<PUBLIC-KEY-FROM-CPANEL>"
```

The public key comes from cPanel — never invent or copy one from
elsewhere. If Resend sends, add Resend's DKIM record from its
dashboard as well (different selector, both can coexist).

## 3. DMARC (TXT on `_dmarc`)

Start in monitor mode, read the aggregate reports for 1–2 weeks, then
tighten. Progression:

```
# Phase 1 — monitor (start here)
_dmarc.dreamvoyagerg.com.  TXT  "v=DMARC1; p=none; rua=mailto:info@dreamvoyagerg.com; fo=1; adkim=r; aspf=r"

# Phase 2 — quarantine a slice, then all (after reports show only legit senders)
_dmarc.dreamvoyagerg.com.  TXT  "v=DMARC1; p=quarantine; pct=25; rua=mailto:info@dreamvoyagerg.com; fo=1; adkim=r; aspf=r"
_dmarc.dreamvoyagerg.com.  TXT  "v=DMARC1; p=quarantine; pct=100; rua=mailto:info@dreamvoyagerg.com; fo=1; adkim=r; aspf=r"

# Phase 3 — reject (only after quarantine is clean)
_dmarc.dreamvoyagerg.com.  TXT  "v=DMARC1; p=reject; rua=mailto:info@dreamvoyagerg.com; fo=1; adkim=r; aspf=r"
```

Notes: `rua` reports go to info@ (create/confirm that mailbox first,
or reports bounce). If reports are ever sent to a different domain,
that domain needs a `dreamvoyagerg.com._report._dmarc` authorization
record — not needed while rua is on-domain.

## 4. MX (receiving)

Confirm in Zone Editor that MX points at the cPanel mail host, e.g.:

```
dreamvoyagerg.com.  MX  0  mail.dreamvoyagerg.com.
```

(Confirm the exact host in cPanel → Email Routing; do not change MX
blindly — a wrong MX breaks incoming mail.)

## Verify after changes

1. cPanel → Email Deliverability: SPF and DKIM show valid/green.
2. Send a test mail (password reset / booking confirmation) to a
   Gmail address → "Show original": SPF PASS, DKIM PASS, DMARC PASS.
3. Wait for the first DMARC aggregate report at info@ (daily).
