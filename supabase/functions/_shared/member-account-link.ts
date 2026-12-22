// This public URL carries no credentials or booking identifiers.
export const memberAccountUrl = "https://bookaclass.gr/?account=student";

export function memberAccountLinkLabel(greek: boolean) {
  return greek ? "Επιστροφή στον λογαριασμό σου" : "Return to your account";
}

export function memberAccountLinkHtml(greek: boolean) {
  return `<p><a href="${memberAccountUrl}" style="display:inline-block;background:#0f766e;color:#fff;padding:12px 18px;border-radius:8px;text-decoration:none;font-weight:bold">${memberAccountLinkLabel(greek)}</a></p>`;
}
