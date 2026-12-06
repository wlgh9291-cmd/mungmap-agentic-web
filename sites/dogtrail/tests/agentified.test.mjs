// Checks that Mungmap's network, manifest and actions work together.
// Run: node --test "tests/*.test.mjs"   (Node 22 does not accept a bare folder.)
// These tests use the real runtime objects and the real page code, with no LLM provider.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { ActionRegistry } from "../runtime/actions.js";
import { AgentNetwork, validateNetwork } from "../runtime/kernel.js";

const NETWORK = "mungmap";
const BASE = "http://127.0.0.1:8080";

const { App } = await import("../script.js");
const { registerActions } = await import("../site-actions.js");

// The page loads its data with fetch from its own origin. In Node there is no origin, so
// put the same file in the page object the way boot() would.
const data = JSON.parse(await readFile(new URL("../data/places.json", import.meta.url), "utf8"));
App.page.places = data.places;
App.page.source = data.source;
for (const place of data.places) App.page.byId.set(place.id, place);

const config = JSON.parse(await readFile(new URL("../mungmap.network.json", import.meta.url), "utf8"));
const manifest = JSON.parse(await readFile(new URL("../agent-manifest.json", import.meta.url), "utf8"));
const network = new AgentNetwork(config, NETWORK);

function scope() {
  return { base: BASE, network: NETWORK };
}

async function registry() {
  const reg = new ActionRegistry();
  await registerActions({ register: reg.register.bind(reg, scope()) });
  return reg;
}

async function plan(name, args = {}) {
  const reg = await registry();
  const entry = reg.catalog(scope()).find((item) => item.name === name);
  assert.ok(entry, `action ${name} is registered`);
  return { reg, plan: reg.prepare({ kind: "action", action: entry.ref, arguments: args }) };
}

async function run(name, args = {}) {
  const { reg, plan: prepared } = await plan(name, args);
  const receipts = await reg.execute(prepared, Boolean, "test");
  assert.equal(receipts.length, 1);
  assert.equal(receipts[0].status, "succeeded", `${name}: ${receipts[0].error || ""}`);
  return receipts[0].result;
}

function pick(predicate) {
  const place = App.page.places.find(predicate);
  assert.ok(place, "the fixture data has a place for this test");
  return place;
}

test("the network is valid, has two agents and one front agent", () => {
  const report = validateNetwork(network);
  assert.deepEqual(report.errors, []);
  assert.deepEqual(report.warnings, []);
  const partner = config.tools[0].tools.find((tool) => String(tool).startsWith("http"));
  assert.deepEqual(report.externals, [partner]);
  assert.equal(network.findFrontMan(), "mungmap_guide");
  const names = config.tools.map((tool) => tool.name).sort();
  assert.deepEqual(names, ["entry_desk", "mungmap_guide"]);
});

test("the manifest matches the network and lists every action", async () => {
  const entry = manifest.networks[0];
  assert.equal(entry.name, NETWORK);
  assert.equal(entry.front_man, "mungmap_guide");
  assert.equal(entry.hocon, `./${NETWORK}.network.json`);
  const reg = await registry();
  const registered = reg.catalog(scope()).map((item) => item.name).sort();
  assert.deepEqual(registered, [...manifest.actions.agentTools].sort());
  assert.equal(manifest.actions.bridge, "./bridge/action-bridge.html");
  assert.equal(manifest.deployment.mode, "static");
  assert.equal(manifest.peer_policy.mode, "closed");
});

test("only reads and undoable writes: nothing here claims to be irreversible", async () => {
  const reg = await registry();
  for (const item of reg.catalog(scope())) {
    assert.ok(["read", "write"].includes(item.effect), `${item.name} is ${item.effect}`);
  }
});

test("search_places filters by region, kind, word and free entry", async () => {
  const all = await run("search_places", { limit: 25 });
  assert.ok(all.total > 0);
  assert.ok(all.places.length <= 25);
  const zone = all.places[0].zone;
  const inZone = await run("search_places", { zone, limit: 25 });
  assert.ok(inZone.places.every((place) => place.zone === zone));
  const free = await run("search_places", { freeOnly: true, limit: 25 });
  assert.ok(free.places.length > 0);
  assert.ok(free.places.every((place) => App.page.byId.get(place.id).free === true));
  assert.ok(free.places.every((place) => Boolean(place.fee)));
  const nothing = await run("search_places", { query: "zzzz-no-such-place", limit: 5 });
  assert.equal(nothing.total, 0);
  assert.ok(nothing.note);
});

test("a large dog is not offered a small-dogs-only area", async () => {
  const smallOnly = pick((place) => /소형견\s*전용/.test(place.split || ""));
  const found = await run("search_places", { size: "large", limit: 25 });
  assert.ok(!found.places.some((place) => place.id === smallOnly.id));
  const verdict = await run("check_visit_ready", { id: smallOnly.id, size: "large" });
  assert.equal(verdict.verdict, "no");
  assert.ok(verdict.checks.some((check) => check.status === "fail"));
});

test("check_visit_ready says no to an unregistered dog where registration is required", async () => {
  const park = pick((place) => /필수/.test(place.reg || ""));
  const verdict = await run("check_visit_ready", { id: park.id, size: "small", registered: false });
  assert.equal(verdict.verdict, "no");
  assert.equal(verdict.facts.phone === undefined, false);
  const withDog = await run("check_visit_ready", { id: park.id, size: "small", registered: true });
  assert.notEqual(withDog.verdict, "no");
});

test("a record that states no rule comes back as check, never as yes", async () => {
  const bare = pick((place) => !place.reg && !place.split);
  const verdict = await run("check_visit_ready", { id: bare.id, size: "small" });
  assert.equal(verdict.verdict, "check");
  assert.ok(verdict.checks.some((check) => check.status === "unknown"));
});

test("an unknown id is refused with a reason, not an exception", async () => {
  const result = await run("get_place", { id: "dp-9999" });
  assert.equal(result.ok, false);
  assert.match(result.reason, /No place/);
});

test("the walk list adds, reports and removes a place", async () => {
  const place = pick(() => true);
  const added = await run("add_to_walk_list", { id: place.id });
  assert.equal(added.ok, true);
  assert.ok(added.walklist.some((item) => item.id === place.id));
  const again = await run("add_to_walk_list", { id: place.id });
  assert.equal(again.alreadyThere, true);
  const state = await run("get_site_state");
  assert.ok(state.walklist.some((item) => item.id === place.id));
  const removed = await run("remove_from_walk_list", { id: place.id });
  assert.equal(removed.ok, true);
  assert.ok(!removed.walklist.some((item) => item.id === place.id));
});

test("a visit note is kept on the page and a too-short one is refused", async () => {
  const place = pick(() => true);
  await assert.rejects(() => plan("log_visit_note", { id: place.id, note: "x" }), /Invalid arguments\.note/);
  const saved = await run("log_visit_note", { id: place.id, note: "Water fountain was off in December." });
  assert.equal(saved.ok, true);
  assert.match(saved.where, /browser/);
  const state = await run("get_site_state");
  assert.ok(state.visitNotes.some((note) => note.note.includes("Water fountain")));
});

test("the partner is declared with its origin and a consent label", () => {
  const partner = config.tools[0].tools.find((tool) => String(tool).startsWith("http"));
  assert.ok(partner, "the front agent names Nightvet by URL");
  assert.ok(config.link_labels[partner], "the consent card has a label");
  assert.ok(manifest.allowed_peers.includes(new URL(partner).origin));
});

// ---- the model loop, with a scripted model instead of a provider ---------------------

import { TraceBus } from "../runtime/trace.js";
import { buildToolTable, runAgent } from "../runtime/runner.js";
import { ScriptedModel } from "./scripted_model.mjs";

function runnerContext(registry, model) {
  return {
    network,
    manifest,
    actions: registry,
    baseOrigin: BASE,
    displayOrigin: new URL(BASE).host,
    trace: new TraceBus(),
    isTop: true,
    frontMan: network.findFrontMan(),
    history: [],
    llm: model,
    confirmWebsiteActions: () => true,
  };
}

test("the front agent is offered every website action as a tool", async () => {
  const reg = await registry();
  const ctx = runnerContext(reg, new ScriptedModel([]));
  const spec = network.getAgentSpec(network.findFrontMan());
  const table = await buildToolTable(ctx, spec, [], null);
  const names = [...table.toolByName.keys()].filter((name) => name.startsWith("website_"));
  assert.deepEqual(
    names.sort(),
    manifest.actions.agentTools.map((name) => `website_${name}`).sort(),
  );
  assert.ok(table.toolByName.has("entry_desk"), "the front agent can delegate to entry_desk");
  assert.ok(table.toolByName.has("nightvet"), "the front agent can ask Nightvet");
});

test("a scripted turn searches the list through the runtime and answers from the receipt", async () => {
  const reg = await registry();
  const model = new ScriptedModel([
    { tool: "website_search_places", arguments: { zone: "서울", limit: 5 } },
    { text: "Here are places in 서울." },
  ]);
  const ctx = runnerContext(reg, model);
  const result = await runAgent(ctx, ctx.frontMan, "A place in Seoul", null, []);
  assert.ok(model.toolNames(0).includes("website_search_places"));
  const receipt = model.toolResults(1)[0];
  assert.equal(receipt.status, "succeeded");
  assert.ok(receipt.result.total > 0);
  assert.match(result.text, /서울/);
});

test("the front agent delegates the entry question to entry_desk, which runs the site's rule check", async () => {
  const reg = await registry();
  const park = pick((place) => /필수/.test(place.reg || ""));
  const model = new ScriptedModel([
    { tool: "entry_desk", arguments: { request: `${park.id}, small dog, registered` } },
    { tool: "website_check_visit_ready", arguments: { id: park.id, size: "small", registered: true } },
    { text: `verdict for ${park.name}` },
    { text: "End of turn." },
  ]);
  const ctx = runnerContext(reg, model);
  await runAgent(ctx, ctx.frontMan, "May my registered small dog go in?", null, []);
  // entry_desk ran the site's own rule check and got a receipt.
  const inner = model.toolResults(2)[0];
  assert.equal(inner.status, "succeeded", inner.error);
  assert.equal(inner.result.placeId, park.id);
  // Its answer came back to the front agent as a tool result.
  const back = model.toolResults(3)[0];
  assert.match(JSON.stringify(back), /verdict/);
});
