# DC Whiteboard: live editing and Follow (design, 6 Dec 2026)

Status: DESIGN ONLY. Nothing is built. Owner request (6 Dec 2026): several people (5 or 10) use the same board at once; one person is the host, the others follow the host's view. This is phase 7 of TKT-0535 and also covers Follow.

## What the owner asked for
1. 5 to 10 people on one board at the same time, each sees the others' changes live.
2. A host. The others can **follow** the host: their screen shows what the host shows (pan, zoom, page).
3. Experimental at first: behind the "Show experimental tools" setting.

## What exists today (facts)
- A board is one JSON file per owner in Supabase Storage (`u/<owner>/boards/<id>.json`), saved by the page with its own "Save" and autosave. Objects have ids, so changes can be described object by object.
- Share links (TKT-0533): a token gives Viewer or Editor access to ONE board; the server decides who may read or write it (`lib/whiteboard/wbShare*.js`).
- Supabase project `supabase-divergencie` (us-east-1) is on the **free** plan (read from the Supabase API, 6 Dec 2026). The site runs on Vercel.

## Options
| | A. Supabase Realtime (Broadcast + Presence) | B. Our own WebSocket on Vercel | C. A separate service (PartyKit, Liveblocks, Ably) |
|---|---|---|---|
| New vendor or server | No (already used) | No, but we run the connection code | Yes |
| Fits 5 to 10 people | Yes | Yes, but connections live inside functions with time limits | Yes |
| Cost now | Free plan quota (below) | Function time while connected | Separate bill |
| Work | Medium | High | Medium |
**Recommendation: A.** Least new moving parts, and the join rule can reuse our share tokens.

## How it would work (option A)
- **One channel per board.** The name is a signed value our server gives only to people who may open that board (owner, or a person with a valid share link). Edit-role people may send changes; view-role people only receive. The server refuses to sign a channel name otherwise.
- **Changes are sent object by object**: `add`, `update` (changed fields only), `delete`, each with the object id, a version number and the sender id. When two people change the same object, the higher version wins, ties go to the later timestamp; this is simple, predictable, and enough for a whiteboard (two people rarely edit the same object in the same second). A pen stroke is sent once, when the pen lifts, not point by point.
- **Presence**: who is on the board (name, colour) and a pointer position sent at most twice a second ("collaborative cursors").
- **Host and Follow**: the host starts Follow; the host's viewport (page, zoom, pan) is sent about four times a second while it changes. Everyone else's view follows. If someone pans, zooms or draws, their following pauses and a "Resume following" button shows (as in Microsoft Whiteboard). Only the host stops Follow. The host's name is shown to followers.
- **Saving**: the host's page (or the board owner's) keeps saving to storage as today, so the file stays the source of truth; a person who joins late loads the saved board and then receives live changes. If the host leaves, the next person in the list can take over or the board simply keeps working without Follow.
- **Offline or dropped connection**: the page keeps working locally and re-syncs by reloading the saved board.

## Limits and cost (from Supabase's own pages, checked 6 Dec 2026)
- Free plan: 200 connections at once, 100 messages per second, 20 presence messages per second, 2 million Realtime messages a month. Pro plan: 500, 500, 50 and 5 million messages a month, then $2.50 per extra million.
- **Counting rule** (Supabase usage page): one Broadcast message counts as 1 sent plus 1 for every person subscribed. So with 10 people on a board, each message costs 10.
- **Rough size**, assuming each person sends about 3 messages a second while active (cursor twice a second plus the occasional change): 10 people is about 300 counted messages a second, about 1.1 million for a busy hour. 5 people is about 75 a second, about 0.27 million an hour. Throttling cursors to once a second and sending stroke data only on pen-up cuts this by about half. This is an estimate and must be measured in a test.
- **Risk on the free plan**: if received messages also count against the 100-per-second rate limit, a 10-person session could hit it and connections would be disconnected until traffic drops. The first test with 5 people tells us. The fix is the Pro plan ($25 a month for the project, its price to be confirmed on the Supabase pricing page) or fewer messages.

## Phases (each ships alone, behind the Experimental toggle)
1. **Join and presence**: signed channel from the server, names and coloured cursors of everyone on the board. Proof: 2 browsers see each other.
2. **Live editing**: object changes, versions, conflict rule, late join. Proof: 3 browsers draw at once and end with the same board; a view-only link cannot send changes.
3. **Follow**: host starts and stops, followers follow, pause and resume on touch. Proof: host pans, 4 followers move; a follower pans and pauses.
4. **Load test**: 5 and then 10 simulated people; read the message counts in Supabase; decide Free or Pro.
5. **Hardening**: host leaves, reconnects, size limits, rate limits per person, audit of who can join.

## Safety rules
- Joining needs a server-signed channel name; the share rules of TKT-0533 decide edit or view.
- View-role people cannot send changes: refused by the server when signing and ignored by every page.
- No private data in messages: only board objects and display names.
- Off by default: needs "Show experimental tools".

## Questions for the owner
1. Is the Free plan acceptable for a first test with 5 people? (Upgrade only if the test shows we need it.)
2. Who may host: only the board owner, or any editor who clicks "Follow me"?
3. Should the host be able to lock the board so followers cannot edit while presenting?
4. Display names: real first name, or "Guest 1" for people on a public link?

## Owner answers, 6 Dec 2026
1. Supabase Realtime: approved. Free plan is fine to start; usually 5 people, 10 is a rare case but the design must handle it.
2. Host: only the board owner.
3. The host can lock the board while presenting.
4. People on a public link must choose a name before they edit. The box starts with "Guest 1", "Guest 2"... but they must confirm or change it.
