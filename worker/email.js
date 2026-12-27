// The waiting list confirmation email, sent through Resend (https://resend.com).
// The key is the Worker secret RESEND_API_KEY. With no key, nothing is sent and
// joining the list still works.

const SITE = "https://cobblecrestchronicles.com";
const CONTACT = "cobblecrestchronicles@gmail.com";
const FROM = "Cobblecrest Chronicles <waitlist@cobblecrestchronicles.com>";
const SOCIAL = [
  ["Facebook", "https://www.facebook.com/CobblecrestChronicles"],
  ["Instagram", "https://www.instagram.com/cobblecrest_chronicles/"],
  ["X", "https://x.com/CobblecrestRPG"],
  ["Bluesky", "https://bsky.app/profile/cobblecrest.bsky.social"],
  ["Discord", "https://discord.gg/f2ZK2TtGqE"],
];

// Limits, so the public form can't be used to flood anyone with email.
const PER_DAY = 50;
const PER_ENTRY = 3;

function ordinal(n) {
  const s = ["th", "st", "nd", "rd"];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
}

function esc(s) {
  return String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}

// Greet by name only when it looks like a name. Anyone can type anything in the
// form, and this email goes to whatever address they typed.
function greeting(name) {
  return /^[\p{L}\p{M}][\p{L}\p{M}' \-]{0,39}$/u.test(name) ? `Hello ${name},` : "Hello,";
}

export function confirmationEmail({ name, label, place }) {
  const spot = ordinal(place);
  const hello = greeting(name);
  const subject = `Waiting list: you are ${spot} in line for ${label}`;
  const next = [
    "If a seat opens, Andy emails the first person in line with the sign-up link. You pay for your seat then, not now.",
    "Your place can move up when someone ahead of you gets a seat or leaves the list.",
  ];
  const leave = "To leave the list, or if you did not sign up, reply to this email and Andy will take your name off.";

  const text = [
    hello,
    "",
    `You are on the waiting list for the Cobblecrest Chronicles session on ${label} at State of Comics. You are ${spot} in line.`,
    "",
    ...next.flatMap((p) => [p, ""]),
    `Check your place at any time: ${SITE}/waitlist/`,
    "",
    `Questions? Reply to this email or write to Andy at ${CONTACT}.`,
    "",
    leave,
    "",
    "Andy",
    "Cobblecrest Chronicles",
    "",
    `Website: ${SITE}/`,
    ...SOCIAL.map(([n, u]) => `${n}: ${u}`),
  ].join("\n");

  const p = (inner) => `<p style="margin:0 0 16px">${inner}</p>`;
  const a = (href, t) => `<a href="${href}" style="color:#8e3b1f">${t}</a>`;
  const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${esc(subject)}</title></head>
<body style="margin:0;padding:0;background:#f4efe3">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4efe3"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border:1px solid #cfc8b8"><tr><td style="padding:28px 24px;font-family:Georgia,'Times New Roman',serif;font-size:17px;line-height:1.55;color:#22201c">
<p style="margin:0 0 20px"><a href="${SITE}/"><img src="${SITE}/assets/badge-192.jpg" width="72" height="72" alt="Cobblecrest Chronicles" style="display:block;border:0;border-radius:50%"></a></p>
${p(esc(hello))}
${p(`You are on the waiting list for the Cobblecrest Chronicles session on <strong>${esc(label)}</strong> at State of Comics. You are <strong>${spot} in line</strong>.`)}
${next.map(p).join("\n")}
<p style="margin:0 0 20px"><a href="${SITE}/waitlist/" style="display:inline-block;background:#8e3b1f;color:#fbf8f0;text-decoration:none;font-weight:bold;padding:10px 18px;border-radius:2px">Check your place</a></p>
${p(`Questions? Reply to this email or write to Andy at ${a(`mailto:${CONTACT}`, CONTACT)}.`)}
${p(leave)}
<p style="margin:0 0 20px">Andy<br>Cobblecrest Chronicles</p>
<p style="margin:0;padding-top:16px;border-top:1px solid #cfc8b8;font-size:15px;line-height:1.8">${[["Website", `${SITE}/`], ...SOCIAL].map(([n, u]) => a(u, n)).join(" &nbsp; ")}</p>
</td></tr></table>
</td></tr></table>
</body></html>`;

  return { subject, text, html };
}

// Sends the email and returns true if the mail service accepted it. Never throws:
// a mail problem must not stop someone from joining the list.
// The confirmations table holds only the entry number and the time, no address.
export async function sendConfirmation(env, { entryId, email, name, label, place }) {
  if (!env.RESEND_API_KEY) return false;
  try {
    const db = env.WAITLIST;
    const since = new Date(Date.now() - 86400000).toISOString();
    const used = await db
      .prepare(
        "SELECT (SELECT COUNT(*) FROM confirmations WHERE sent_at > ?1) AS today, (SELECT COUNT(*) FROM confirmations WHERE entry_id = ?2) AS entry"
      )
      .bind(since, entryId)
      .first();
    if (used.today >= PER_DAY || used.entry >= PER_ENTRY) {
      console.log("waitlist email limit reached", used.today, used.entry);
      return false;
    }
    await db
      .prepare("INSERT INTO confirmations (entry_id, sent_at) VALUES (?1, ?2)")
      .bind(entryId, new Date().toISOString())
      .run();
    const r = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        authorization: `Bearer ${env.RESEND_API_KEY}`,
        "content-type": "application/json",
        "user-agent": "cobblecrest-site",
      },
      body: JSON.stringify({ from: FROM, to: [email], reply_to: CONTACT, ...confirmationEmail({ name, label, place }) }),
      signal: AbortSignal.timeout(8000),
    });
    if (!r.ok) console.log("waitlist email refused", r.status, (await r.text()).slice(0, 300));
    return r.ok;
  } catch (err) {
    console.log("waitlist email error", err && err.message);
    return false;
  }
}
