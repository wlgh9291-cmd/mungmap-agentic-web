#!/usr/bin/env node
// Points the two sites at each other, for local checks or for the live deployment.
//
//   node scripts/set-partner.mjs local     the loopback pair the sites ship with
//   node scripts/set-partner.mjs https://nightvet.example https://mungmap.example
//
// It edits the sources (the .hocon, agent-manifest.json and the page constants), never the
// generated .network.json: rebuild after it runs.
import { readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const LOCAL = { mungmap: "http://127.0.0.1:8080", nightvet: "http://127.0.0.1:8081" };

function parseBase(value, label) {
  let url;
  try {
    url = new URL(value);
  } catch {
    throw new Error(`${label} must be a URL, such as https://nightvet.example: ${value}`);
  }
  if (!/^https?:$/.test(url.protocol)) throw new Error(`${label} must be http or https: ${value}`);
  return url.origin;
}

const args = process.argv.slice(2);
let mungmap;
let nightvet;
if (args[0] === "local" || args.length === 0) {
  mungmap = LOCAL.mungmap;
  nightvet = LOCAL.nightvet;
} else if (args.length === 2) {
  nightvet = parseBase(args[0], "The Nightvet base");
  mungmap = parseBase(args[1], "The Mungmap base");
} else {
  console.error("Usage: node scripts/set-partner.mjs local | <nightvet base> <mungmap base>");
  process.exit(2);
}

const nightvetNetwork = `${nightvet}/nightvet`;
const mungmapNetwork = `${mungmap}/mungmap`;

async function edit(file, pairs) {
  const full = path.join(root, file);
  let text = await readFile(full, "utf8");
  for (const [from, to] of pairs) {
    text = text.split(from).join(to);
  }
  await writeFile(full, text);
  console.log("updated", file);
}

// Mungmap calls Nightvet: the tool URL, the consent-card label, allowed_peers, and the
// page's own link to the partner.
await edit("sites/dogtrail/mungmap.hocon", [
  ["http://127.0.0.1:8081/nightvet", nightvetNetwork],
  ["https://nightvet.example/nightvet", nightvetNetwork],
]);
const manifestPath = path.join(root, "sites/dogtrail/agent-manifest.json");
const manifest = JSON.parse(await readFile(manifestPath, "utf8"));
manifest.allowed_peers = [nightvet];
await writeFile(manifestPath, JSON.stringify(manifest, null, 2) + "\n");
console.log("updated sites/dogtrail/agent-manifest.json");
await edit("sites/dogtrail/script.js", [
  ["http://127.0.0.1:8081/", `${nightvet}/`],
]);

// Nightvet links back to Mungmap on its own page.
await edit("sites/nightvet/script.js", [
  ["http://127.0.0.1:8080/", `${mungmap}/`],
]);

console.log(`
Mungmap  ${mungmap}
  calls  ${nightvetNetwork}
Nightvet ${nightvet}
  calls  nothing; its bridge shares reads with every site

Next: rebuild both networks, then run the checks.
  node skills/agentify-website/scripts/build_network.mjs sites/dogtrail/mungmap.hocon --manifest sites/dogtrail/agent-manifest.json
  node skills/agentify-website/scripts/build_network.mjs sites/nightvet/nightvet.hocon --manifest sites/nightvet/agent-manifest.json
Mungmap's own network URL: ${mungmapNetwork}
Nightvet's own network URL: ${nightvetNetwork}
`);
