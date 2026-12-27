# Cobblecrest Chronicles website

Source files for cobblecrestchronicles.com. Claude edits these files when Andy asks for a change, and Cloudflare publishes every saved change on its own.

## How the site is built

- `src/pages/` holds one file per page. Each file starts with a short comment that gives the page's title, description, web address and menu item.
- `src/layout.html` holds the header, menu and footer that every page shares.
- `src/static/` holds the stylesheets, logo files, icons, and the Cloudflare settings files `_redirects` and `_headers`.
- `tools/build.py` puts the pages into the layout and writes the finished site to `site/`. Run `python3 tools/build.py` after any change. It needs only Python 3.
- `site/` is what Cloudflare publishes. It is rebuilt by the script, so edit `src/`, never `site/`.

## Cloudflare settings

The site runs as a Cloudflare Worker named `cobblecrest-site`, the same kind of project as the Cobblecrest Archive. It serves the `site/` folder as plain files. Its only server code is in `worker/`. `worker/index.js` answers the waiting list addresses under `/api/waitlist/`. `wrangler.toml` holds the settings.

| Setting (Worker, then Settings, then Builds) | Value |
| --- | --- |
| Git repository | `lindsayandy/cobblecrest-site` |
| Production branch | `main` |
| Build command | leave empty |
| Deploy command | `npx wrangler deploy` |
| Root directory | `/` |

The built `site/` folder is saved in the repository, so Cloudflare does not need to build anything. It only uploads the folder. Cloudflare reads `_redirects` and `_headers` from the folder, and unknown addresses get `404.html`.

Live at https://cobblecrestchronicles.com since October 22, 2026. The Worker serves the bare address and www. A Cloudflare redirect rule sends www to the bare address with a 301, and "Always Use HTTPS" (SSL/TLS, Edge Certificates) sends plain http addresses to https. The domain's DNS is on Cloudflare (free plan); the registration stays at Squarespace. Cloudflare Web Analytics counts visits (automatic setup, no code in the pages). The test address https://cobblecrest-site.cobblecrest.workers.dev still works.

Why a Worker and not Cloudflare Pages: in October 2026 Cloudflare's guidance says to use Workers for new projects, and new features go to Workers. Pages still works. Using a Worker keeps the site and the Archive on one system.

## Waiting list

The page at `/waitlist/` lets players join the waiting list for a full Monday session and check their place in line. Added December 19, 2026.

- The list is in the Cloudflare D1 database `cobblecrest-waitlist` (id `57880950-4f24-43d8-bd6a-810ecdb5a07f`), bound to the Worker as `WAITLIST` in `wrangler.toml`.
- Table `sessions`: one row per upcoming State of Comics session (`id` is the date as YYYY-MM-DD, `label` such as "Mon, Jan 4, 2027", `seats_left`). Only State of Comics sessions go here, never the homeschool tables.
- Table `entries`: one row per person per session, with name, character, email, `created_at` (UTC), `source` (`form` or `square`), `status` (Waiting, Offered a seat, Seated or Declined) and `how` (a note on where the entry came from).
- Place in line counts entries for the same session with status Waiting or Offered a seat that joined earlier.
- The scheduled task "Cobblecrest waiting list watch" fills `sessions` from Square, adds people who missed a Square checkout, and keeps statuses in step with Andy's Claude Sheet "January 2027 waiting list". Andy changes statuses in that sheet.
- Confirmation email (added December 27, 2026): when someone joins on the website, `worker/email.js` emails them their session and place in line through Resend (free plan, 100 emails a day). It sends from `waitlist@cobblecrestchronicles.com`, and replies go to cobblecrestchronicles@gmail.com. The key is the Worker secret `RESEND_API_KEY`. Without the key, joining still works and no email goes out. Joining again under the same email sends nothing new. People added from Square do not get this email.
- Table `confirmations`: one row per email attempt (`entry_id`, `sent_at`). It holds no address. The Worker uses it to stop at 50 emails a day and 3 per entry.
- Advance notice (added December 27, 2026): an optional checkbox on the form signs the person up to the Kit form "Advance notice". Its number goes in `data-kit-form` in `src/pages/waitlist.html`. The checkbox is hidden until that number is filled in. When it is, also add a line to the privacy page that says checking the box sends the email address to Kit. Kit holds that list and handles confirming and unsubscribing, and nothing about it is stored in the database. The notice gives only the date and time that the State of Comics email goes out, never the sign-up links. When sending, pick only that form's subscribers, and leave them out of plan and guide news unless they signed up for that too.
- The Worker never shows a name or an email. `/api/waitlist/spot` returns only places in line for the email typed.

## The next sign-up links date

The Play and Waiting list pages have a box that says when the next State of Comics sign-up email goes out. It gives everyone the same notice the Discord players get. To update it, fill in the month and the send time in `src/next-links.txt`, run `python3 tools/build.py` and publish. Do it at the same time as the Discord post. After the send time passes, the box changes on its own to say the links went out. Never put the sign-up links in it.

## Undoing a change

GitHub keeps every version of every file. Any change can be undone by restoring the earlier version, and Cloudflare then republishes the site.

## Credits

- Look and feel: the Cobblecrest Design System (made in Claude Design, October 2026). `src/static/css/tokens.css` is copied from it unchanged.
- Icons: [Lucide](https://lucide.dev) 0.414.0, ISC license (see `src/static/assets/icons/LICENSE-lucide.txt`).
- Fonts: Cinzel, EB Garamond, Alegreya Sans, Alegreya Sans SC and Courier Prime, loaded from Google Fonts.

## Parked ideas

- **Public Feat Forge (looked at October 22, 2026, parked by Andy).** The table version (claude.ai artifact "Cobblecrest Feat Forge") can't be linked. Its open feat grants and players' submissions show character names to anyone who opens it, and it needs a Claude sign-in. Its "Describe it" mode works only in the Google version, which uses an AI model. The plan if Andy picks it up again: a separate practice-only page on the Tools page, with the menu builder, point budget, scoring and D&D Beyond entry card, and with no grants, submissions, DM desk, sign-in or AI. Drafts would save in the visitor's browser. Check the rules text first: keep SRD wording with credit, and summarize or drop feats from paid books.
