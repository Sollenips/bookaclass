# School partner agreements

The migration seeds `el-draft-1` for review. The invitation endpoint selects the latest approved version and refuses to issue invitations while no approved version exists.

Before activation, obtain approval for the VAT wording, the trial attribution window in days and the payment deadline in days. Have the Greek agreement and privacy notice reviewed, including the contracting entity, data controller, contact details and retention period. Insert the reviewed text as a new version with a unique `version`, `agreement_text`, `privacy_text`, `vat_terms`, `attribution_days`, `payment_deadline_days`, and `approved_at`. The database appends the approved financial settings to the agreement before saving the immutable version. Keep drafts unapproved. The window starts on the trial date and payment is measured from invoice issuance under the draft.

For an approved rollout, apply `20261201124500_school_partner_agreements.sql` and deploy the `school-partner-agreement` Edge Function with gateway JWT verification disabled. The private invitation endpoint authenticates with the hashed token. The invitation and receipt administration actions verify a Supabase user session and the database administrator role.

Set `SCHOOL_AGREEMENT_SITE_URL` to the canonical HTTPS origin that serves the frontend. The function uses the existing `SMTP_HOST`, `SMTP_USER`, `SMTP_PASS`, `SMTP_PORT` (465), and optional `MAIL_FROM` (a mailbox address). For staging, use a test site, synthetic data and a mail catcher or test mailbox.

An administrator independently confirms the submitted address belongs to the school before sending. The email link expires after 72 hours and can record one acceptance. Reissuing a link revokes the previous one. The Requests tab shows the audit record and allows a failed receipt to be retried at the accepted address.
