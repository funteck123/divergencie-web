import { MAX_BODY_BYTES, WB_ASSET_ID, WB_ID, validBoard } from "./wbRules.js";
import { TOKEN_RE, assetsOf, decideRead, decideWrite, makeShare, newToken, ownerSharePath, parseSetting, sameToken, sharePath } from "./wbShare.js";

// TKT-0533: what each share route does, with storage handed in (`kv`, `boards`, `assets`) so the tests run on an in-memory fake and the routes run on Supabase Storage.
// Every function answers { status, body } and never throws for a refusal. `session` is { userId } or null.

const fail = (status, error) => ({ status, body: { error } });

export function createShareApi({ kv, boards, assets, ownerName = async () => "" }) {
  /** The share record for a token, or null. The token is checked against its stored copy in constant time, as a second guard after the exact-path lookup. */
  async function byToken(token) {
    if (typeof token !== "string" || !TOKEN_RE.test(token)) return null;
    const s = await kv.read(sharePath(token));
    return s && sameToken(s.token, token) ? s : null;
  }
  const urlOf = (token) => `/whiteboard.html?share=${token}`;

  return {
    /** Owner: make or change the link of one of their boards. Changing access or role keeps the same token. */
    async create({ session, body }) {
      if (!session?.userId) return fail(401, "Not authenticated.");
      const set = parseSetting(body);
      if (!set) return fail(400, "Bad share setting.");
      if (!(await boards.load(session.userId, set.boardId))) return fail(404, "Save the board first, then share it.");
      const have = await kv.read(ownerSharePath(session.userId, set.boardId));
      const old = have?.token ? await byToken(have.token) : null;
      const share = makeShare({ owner: session.userId, boardId: set.boardId, access: set.access, role: set.role, token: old && old.owner === session.userId ? old.token : newToken(), createdAt: old?.createdAt });
      await kv.write(sharePath(share.token), share);
      await kv.write(ownerSharePath(session.userId, set.boardId), { token: share.token });
      return { status: 200, body: { token: share.token, url: urlOf(share.token), access: share.access, role: share.role } };
    },
    /** Owner: the current setting of one of their boards ("restricted" when there is no link). */
    async status({ session, boardId }) {
      if (!session?.userId) return fail(401, "Not authenticated.");
      if (typeof boardId !== "string" || !WB_ID.test(boardId)) return fail(400, "Bad board id.");
      const have = await kv.read(ownerSharePath(session.userId, boardId));
      const s = have?.token ? await byToken(have.token) : null;
      if (!s || s.owner !== session.userId) return { status: 200, body: { access: "restricted" } };
      return { status: 200, body: { token: s.token, url: urlOf(s.token), access: s.access, role: s.role } };
    },
    /** Owner: stop sharing. The old link stops working at once. */
    async revoke({ session, boardId }) {
      if (!session?.userId) return fail(401, "Not authenticated.");
      if (typeof boardId !== "string" || !WB_ID.test(boardId)) return fail(400, "Bad board id.");
      const have = await kv.read(ownerSharePath(session.userId, boardId));
      const s = have?.token ? await byToken(have.token) : null;
      if (s && s.owner === session.userId) await kv.remove(sharePath(s.token));
      await kv.remove(ownerSharePath(session.userId, boardId));
      return { status: 200, body: { access: "restricted" } };
    },
    /** Anyone the link allows: the board, the role and who shared it. */
    async read({ token, session }) {
      const s = await byToken(token);
      const d = decideRead(s, session);
      if (!d.ok) return fail(d.status, d.status === 401 ? "Sign in to open this link." : "This link is not available.");
      const board = await boards.load(s.owner, s.boardId);
      if (!board) return fail(404, "This link is not available.");
      return { status: 200, body: { board, role: s.role, ownerName: await ownerName(s.owner) } };
    },
    /** Edit links only: save that one board. The board must name the linked id; the owner and board come from the link, never from the request. */
    async write({ token, session, text }) {
      const s = await byToken(token);
      const d = decideWrite(s, session);
      if (!d.ok) return fail(d.status, d.status === 401 ? "Sign in to edit this board." : d.status === 403 ? "This link is view only." : "This link is not available.");
      if (!text || text.length > MAX_BODY_BYTES) return fail(413, "Board too large to save online.");
      let board;
      try { board = JSON.parse(text); } catch { return fail(400, "Not JSON."); }
      if (!validBoard(s.boardId, board)) return fail(400, "Not a board.");
      delete board.force; // a shared edit never forces a smaller copy over the owner's board
      const r = await boards.save(s.owner, s.boardId, board);
      return r.status === 409 ? fail(409, "Kept the larger copy.") : { status: 200, body: { ok: true } };
    },
    /** One file of the linked board. Only ids the board refers to are served; any other id of the owner answers 404. */
    async asset({ token, session, id }) {
      const s = await byToken(token);
      const d = decideRead(s, session);
      if (!d.ok) return fail(d.status, d.status === 401 ? "Sign in to open this link." : "Not found.");
      if (typeof id !== "string" || !WB_ASSET_ID.test(id)) return fail(404, "Not found.");
      const board = await boards.load(s.owner, s.boardId);
      if (!board || !assetsOf(board).has(id)) return fail(404, "Not found.");
      const a = await assets.load(s.owner, id);
      return a ? { status: 200, asset: a } : fail(404, "Not found.");
    },
  };
}
