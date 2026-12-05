import test from "node:test";
import assert from "node:assert/strict";
import { TOKEN_RE, assetsOf, decideRead, decideWrite, newToken, parseSetting, sameToken } from "./wbShare.js";
import { createShareApi } from "./wbShareApi.js";

const A_PNG = "a".repeat(64) + ".png", B_PNG = "b".repeat(64) + ".png", C_PDF = "c".repeat(64) + ".pdf";

function fakeWorld() {
  const files = new Map(), boards = new Map(), assets = new Map();
  boards.set("alice|b1", { id: "b1", objs: [{ id: "o1", t: "img", asset: A_PNG }, { id: "o2", t: "link", url: `/api/wb/asset?id=${C_PDF}` }] });
  boards.set("alice|b2", { id: "b2", objs: [{ id: "o9", t: "img", asset: B_PNG }] });
  boards.set("bob|b1", { id: "b1", objs: [] });
  for (const k of [A_PNG, B_PNG, C_PDF]) assets.set(`alice|${k}`, { bytes: Buffer.from("x"), type: "image/png" });
  assets.set(`bob|${A_PNG}`, { bytes: Buffer.from("bobs"), type: "image/png" });
  const api = createShareApi({
    kv: { read: async (p) => files.get(p) ?? null, write: async (p, v) => { files.set(p, JSON.parse(JSON.stringify(v))); }, remove: async (p) => { files.delete(p); } },
    boards: { load: async (o, id) => boards.get(`${o}|${id}`) ?? null, save: async (o, id, b) => { boards.set(`${o}|${id}`, b); return { status: 200 }; } },
    assets: { load: async (o, id) => assets.get(`${o}|${id}`) ?? null },
    ownerName: async () => "Alice",
  });
  return { api, files, boards };
}
const alice = { userId: "alice" }, bob = { userId: "bob" };
const share = async (api, access, role, boardId = "b1") => (await api.create({ session: alice, body: { boardId, access, role } })).body;
const edit = (id, n = 1) => JSON.stringify({ id, objs: Array.from({ length: n }, (_, i) => ({ id: `n${i}` })) });

test("tokens: 24 random bytes, unguessable shape, constant-time compare", () => {
  const t = newToken();
  assert.ok(TOKEN_RE.test(t) && t.length >= 32);
  assert.notEqual(t, newToken());
  assert.ok(sameToken(t, t) && !sameToken(t, t + "x") && !sameToken(t, undefined));
});

test("rules: read and write decisions", () => {
  const anyView = { access: "anyone", role: "view" }, anyEdit = { access: "anyone", role: "edit" }, inView = { access: "signed-in", role: "view" }, inEdit = { access: "signed-in", role: "edit" };
  assert.deepEqual(decideRead(null, alice), { ok: false, status: 404 });
  assert.equal(decideRead(anyView, null).ok, true);
  assert.equal(decideRead(inView, null).status, 401);
  assert.equal(decideRead(inView, alice).ok, true);
  assert.equal(decideWrite(anyView, null).status, 403);
  assert.equal(decideWrite(anyView, alice).status, 403);
  assert.equal(decideWrite(anyEdit, null).ok, true);
  assert.equal(decideWrite(inEdit, null).status, 401);
  assert.equal(decideWrite(inEdit, bob).ok, true);
  assert.equal(parseSetting({ boardId: "b1", access: "anyone", role: "owner" }), null);
  assert.equal(parseSetting({ boardId: "../x", access: "anyone", role: "view" }), null);
  assert.equal(parseSetting({ boardId: "b1", access: "public", role: "view" }), null);
});

test("restricted board (no link): nobody else can read it, and a guessed token finds nothing", async () => {
  const { api } = fakeWorld();
  assert.equal((await api.status({ session: alice, boardId: "b1" })).body.access, "restricted");
  for (const token of ["x".repeat(32), newToken(), "../" + "a".repeat(40), "", undefined]) assert.equal((await api.read({ token, session: bob })).status, 404);
});

test("anyone + view: readable with no session, never writable, even by crafting a PUT", async () => {
  const { api, boards } = fakeWorld();
  const { token } = await share(api, "anyone", "view");
  const r = await api.read({ token, session: null });
  assert.equal(r.status, 200); assert.equal(r.body.role, "view"); assert.equal(r.body.ownerName, "Alice");
  for (const session of [null, bob, alice]) assert.equal((await api.write({ token, session, text: edit("b1") })).status, 403);
  assert.equal(boards.get("alice|b1").objs.length, 2, "the board is untouched");
});

test("anyone + edit: writable with no session, only that board, owner and id come from the link", async () => {
  const { api, boards } = fakeWorld();
  const { token } = await share(api, "anyone", "edit");
  assert.equal((await api.write({ token, session: null, text: edit("b1", 3) })).status, 200);
  assert.equal(boards.get("alice|b1").objs.length, 3);
  assert.equal((await api.write({ token, session: null, text: edit("b2", 5) })).status, 400, "a body that names another board is refused");
  assert.equal(boards.get("alice|b2").objs.length, 1);
  assert.equal(boards.get("bob|b1").objs.length, 0);
  assert.equal((await api.write({ token, session: null, text: "not json" })).status, 400);
});

test("signed-in links refuse a request with no session (401) and accept any session", async () => {
  const { api } = fakeWorld();
  const view = await share(api, "signed-in", "view");
  assert.equal((await api.read({ token: view.token, session: null })).status, 401);
  assert.equal((await api.read({ token: view.token, session: bob })).status, 200);
  assert.equal((await api.asset({ token: view.token, session: null, id: A_PNG })).status, 401);
  const e = await share(api, "signed-in", "edit");
  assert.equal(e.token, view.token, "changing role keeps the same link");
  assert.equal((await api.write({ token: e.token, session: null, text: edit("b1") })).status, 401);
  assert.equal((await api.write({ token: e.token, session: bob, text: edit("b1") })).status, 200);
});

test("only the owner makes, changes or revokes a link, and only for their own board", async () => {
  const { api } = fakeWorld();
  assert.equal((await api.create({ session: null, body: { boardId: "b1", access: "anyone", role: "view" } })).status, 401);
  assert.equal((await api.create({ session: bob, body: { boardId: "b2", access: "anyone", role: "view" } })).status, 404, "bob has no board b2");
  const { token } = await share(api, "anyone", "view");
  const bobs = await api.create({ session: bob, body: { boardId: "b1", access: "anyone", role: "edit" } });
  assert.notEqual(bobs.body.token, token, "bob's b1 is a different board with its own link");
  assert.equal((await api.read({ token, session: null })).body.board.objs.length, 2, "alice's link still opens alice's board");
  await api.revoke({ session: bob, boardId: "b1" });
  assert.equal((await api.read({ token, session: null })).status, 200, "bob cannot revoke alice's link");
  assert.equal((await api.status({ session: bob, boardId: "b2" })).body.access, "restricted");
});

test("revoke kills the link at once, and the board can be shared again with a new link", async () => {
  const { api } = fakeWorld();
  const { token } = await share(api, "anyone", "edit");
  await api.revoke({ session: alice, boardId: "b1" });
  assert.equal((await api.read({ token, session: null })).status, 404);
  assert.equal((await api.write({ token, session: null, text: edit("b1") })).status, 404);
  assert.equal((await api.asset({ token, session: null, id: A_PNG })).status, 404);
  assert.equal((await api.status({ session: alice, boardId: "b1" })).body.access, "restricted");
  assert.notEqual((await share(api, "anyone", "view")).token, token);
});

test("a link serves only the assets its own board refers to, from its own owner", async () => {
  const { api } = fakeWorld();
  assert.deepEqual([...assetsOf({ objs: [{ asset: A_PNG }, { url: `/api/wb/asset?id=${C_PDF}` }] })].sort(), [A_PNG, C_PDF]);
  const { token } = await share(api, "anyone", "view");
  assert.equal((await api.asset({ token, session: null, id: A_PNG })).status, 200);
  assert.equal((await api.asset({ token, session: null, id: C_PDF })).status, 200);
  assert.equal((await api.asset({ token, session: null, id: B_PNG })).status, 404, "alice's picture of another board");
  assert.equal((await api.asset({ token, session: null, id: "../" + A_PNG })).status, 404);
  assert.equal((await api.asset({ token, session: null, id: "d".repeat(64) + ".png" })).status, 404);
});

test("a token for board A cannot read board B", async () => {
  const { api } = fakeWorld();
  const a = await share(api, "anyone", "view", "b1");
  const b = await share(api, "anyone", "view", "b2");
  assert.notEqual(a.token, b.token);
  assert.equal((await api.read({ token: a.token, session: null })).body.board.id, "b1");
  assert.equal((await api.read({ token: b.token, session: null })).body.board.id, "b2");
  assert.equal((await api.asset({ token: a.token, session: null, id: B_PNG })).status, 404);
});
