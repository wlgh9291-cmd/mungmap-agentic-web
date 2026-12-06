// Checks that Nightvet's network, manifest and actions work together.
// Run: node --test "tests/*.test.mjs"
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { ActionRegistry } from "../runtime/actions.js";
import { AgentNetwork, validateNetwork } from "../runtime/kernel.js";

const NETWORK = "nightvet";
const BASE = "http://127.0.0.1:8081";

const { App } = await import("../script.js");
const { registerActions } = await import("../site-actions.js");

const data = JSON.parse(await readFile(new URL("../data/vets.json", import.meta.url), "utf8"));
App.page.vets = data.hospitals;
App.page.source = data.source;
for (const vet of data.hospitals) App.page.byId.set(vet.id, vet);

const config = JSON.parse(await readFile(new URL("../nightvet.network.json", import.meta.url), "utf8"));
const manifest = JSON.parse(await readFile(new URL("../agent-manifest.json", import.meta.url), "utf8"));
const network = new AgentNetwork(config, NETWORK);

const scope = () => ({ base: BASE, network: NETWORK });

async function run(name, args = {}) {
  const reg = new ActionRegistry();
  await registerActions({ register: reg.register.bind(reg, scope()) });
  const entry = reg.catalog(scope()).find((item) => item.name === name);
  assert.ok(entry, `action ${name} is registered`);
  const receipts = await reg.execute(reg.prepare({ kind: "action", action: entry.ref, arguments: args }), Boolean, "test");
  assert.equal(receipts[0].status, "succeeded", receipts[0].error);
  return receipts[0].result;
}

test("the network is valid and has one front agent", () => {
  const report = validateNetwork(network);
  assert.deepEqual(report.errors, []);
  assert.deepEqual(report.warnings, []);
  assert.equal(network.findFrontMan(), "nightvet_desk");
});

test("the manifest matches the network and lists every action", async () => {
  const entry = manifest.networks[0];
  assert.equal(entry.name, NETWORK);
  assert.equal(entry.front_man, "nightvet_desk");
  const reg = new ActionRegistry();
  await registerActions({ register: reg.register.bind(reg, scope()) });
  assert.deepEqual(
    reg.catalog(scope()).map((item) => item.name).sort(),
    [...manifest.actions.agentTools].sort(),
  );
  assert.equal(manifest.peer_policy.mode, "closed");
  assert.deepEqual(manifest.allowed_peers, []);
});

test("search_vets filters by province and by the 24-hour list", async () => {
  const all = await run("search_vets", { limit: 20 });
  assert.ok(all.total > 1000);
  const sido = all.clinics[0].area.split(" ")[0];
  const inProvince = await run("search_vets", { sido, limit: 20 });
  assert.ok(inProvince.clinics.every((clinic) => clinic.area.startsWith(sido)));
  const night = await run("search_vets", { only24: true, limit: 20 });
  assert.ok(night.total > 0 && night.total < all.total);
  assert.ok(night.clinics.every((clinic) => clinic.open24h === true));
  assert.ok(night.clinics.every((clinic) => Boolean(clinic.phone) || clinic.phone === null));
});

test("a district search returns only clinics whose address names it", async () => {
  const target = App.page.vets.find((vet) => vet.h24 === 1 && vet.sigungu);
  const found = await run("search_vets", { district: target.sigungu, limit: 20 });
  assert.ok(found.total > 0);
  assert.ok(found.clinics.every((clinic) => {
    const vet = App.page.byId.get(clinic.id);
    return `${vet.sigungu} ${vet.addr}`.includes(target.sigungu);
  }));
});

test("get_vet explains what the 24-hour flag does and does not mean", async () => {
  const clinic = App.page.vets.find((vet) => vet.h24 === 1);
  const flagged = await run("get_vet", { id: clinic.id });
  assert.equal(flagged.ok, true);
  assert.match(flagged.clinic.open24hMeaning, /not a live status/);
  const plain = App.page.vets.find((vet) => vet.h24 !== 1);
  const unf = await run("get_vet", { id: plain.id });
  assert.match(unf.clinic.open24hMeaning, /does not appear on the 24-hour list/);
});

test("an unknown clinic id is refused with a reason", async () => {
  const result = await run("get_vet", { id: "v-999999" });
  assert.equal(result.ok, false);
  assert.match(result.reason, /No clinic/);
});
