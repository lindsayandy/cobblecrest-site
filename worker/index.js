// Cobblecrest Chronicles website Worker.
// The site's pages are plain files in site/. This script only answers the
// waiting list addresses under /api/waitlist/. Everything else goes to the files.
// The list lives in the D1 database "cobblecrest-waitlist" (binding WAITLIST).
// The nightly "Cobblecrest waiting list watch" task fills the sessions table from
// Square and keeps statuses in step with Andy's waiting list sheet.

import { sendConfirmation } from "./email.js";

const ACTIVE = "('Waiting','Offered a seat')";
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
  });
}

function todayET() {
  return new Date().toLocaleDateString("en-CA", { timeZone: "America/New_York" });
}

function clean(v, max) {
  if (typeof v !== "string") return "";
  return v.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, max);
}

async function place(db, row) {
  const r = await db
    .prepare(
      `SELECT COUNT(*) AS n FROM entries WHERE session_id = ?1 AND status IN ${ACTIVE}
       AND (created_at < ?2 OR (created_at = ?2 AND id < ?3))`
    )
    .bind(row.session_id, row.created_at, row.id)
    .first();
  return (r ? r.n : 0) + 1;
}

async function readBody(request) {
  const len = Number(request.headers.get("content-length") || 0);
  if (len > 4000) return null;
  try {
    return await request.json();
  } catch {
    return null;
  }
}

async function sessions(env) {
  const { results } = await env.WAITLIST
    .prepare("SELECT id, label, seats_left FROM sessions WHERE id >= ?1 ORDER BY id")
    .bind(todayET())
    .all();
  return json({ sessions: results });
}

async function join(request, env) {
  const b = await readBody(request);
  if (!b) return json({ error: "Something went wrong. Please try again." }, 400);
  if (clean(b.website, 200)) return json({ ok: true, label: "", place: 0 }); // filled only by bots
  const sessionId = clean(b.session, 10);
  const name = clean(b.name, 80);
  const character = clean(b.character, 80);
  const email = clean(b.email, 200).toLowerCase();
  if (!name) return json({ error: "Please enter your name." }, 400);
  if (!EMAIL_RE.test(email)) return json({ error: "Please enter a working email address." }, 400);
  const db = env.WAITLIST;
  const s = await db.prepare("SELECT id, label FROM sessions WHERE id = ?1 AND id >= ?2").bind(sessionId, todayET()).first();
  if (!s) return json({ error: "Please pick a session from the list." }, 400);

  let emailChanged = false;
  let row = await db
    .prepare("SELECT id, session_id, created_at, status FROM entries WHERE session_id = ?1 AND lower(email) = ?2")
    .bind(s.id, email)
    .first();
  if (!row) {
    // Same name already on this session's list under another email (for example an entry
    // added from a missed Square checkout). Keep the earlier place and take the new email.
    row = await db
      .prepare("SELECT id, session_id, created_at, status FROM entries WHERE session_id = ?1 AND lower(trim(name)) = lower(?2)")
      .bind(s.id, name)
      .first();
    if (row) {
      await db.prepare("UPDATE entries SET email = ?1 WHERE id = ?2").bind(email, row.id).run();
      emailChanged = true;
    }
  }
  let already = true;
  if (!row) {
    already = false;
    const now = new Date().toISOString().replace(/\.\d+Z$/, "Z");
    await db
      .prepare(
        "INSERT INTO entries (session_id, name, character, email, created_at, source, status) VALUES (?1, ?2, ?3, ?4, ?5, 'form', 'Waiting')"
      )
      .bind(s.id, name, character || null, email, now)
      .run();
    row = await db
      .prepare("SELECT id, session_id, created_at, status FROM entries WHERE session_id = ?1 AND lower(email) = ?2")
      .bind(s.id, email)
      .first();
  }
  const active = row.status === "Waiting" || row.status === "Offered a seat";
  const n = active ? await place(db, row) : null;
  // Email a new entry, or an entry that just got a new address. Joining twice sends nothing new.
  const emailed =
    n && (!already || emailChanged)
      ? await sendConfirmation(env, { entryId: row.id, email, name, label: s.label, place: n })
      : false;
  return json({ ok: true, already, label: s.label, status: row.status, place: n, emailed });
}

async function spot(request, env) {
  const b = await readBody(request);
  const email = b ? clean(b.email, 200).toLowerCase() : "";
  if (!EMAIL_RE.test(email)) return json({ error: "Please enter the email address you signed up with." }, 400);
  const db = env.WAITLIST;
  const { results } = await db
    .prepare(
      `SELECT e.id, e.session_id, e.created_at, e.status, s.label FROM entries e JOIN sessions s ON s.id = e.session_id
       WHERE lower(e.email) = ?1 AND e.session_id >= ?2 ORDER BY e.session_id`
    )
    .bind(email, todayET())
    .all();
  const out = [];
  for (const r of results) {
    const active = r.status === "Waiting" || r.status === "Offered a seat";
    out.push({ label: r.label, status: r.status, place: active ? await place(db, r) : null });
  }
  return json({ spots: out });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname.startsWith("/api/waitlist/")) {
      try {
        if (url.pathname === "/api/waitlist/sessions" && request.method === "GET") return await sessions(env);
        if (url.pathname === "/api/waitlist/join" && request.method === "POST") return await join(request, env);
        if (url.pathname === "/api/waitlist/spot" && request.method === "POST") return await spot(request, env);
        return json({ error: "Not found." }, 404);
      } catch (err) {
        console.log("waitlist error", err && err.message);
        return json({ error: "The waiting list is not answering right now. Please email Andy instead." }, 500);
      }
    }
    return env.ASSETS.fetch(request);
  },
};
