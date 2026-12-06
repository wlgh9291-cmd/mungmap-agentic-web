# Verification evidence (2026-12-06)

Everything below was run against the deployed sites, not a mock. Commands assume the
challenge repository is cloned next to this one:

```shell
SK=../agentic-web/skills/agentify-website/scripts
```

## 1. Build and validation

```
$ node $SK/build_network.mjs sites/dogtrail/mungmap.hocon --manifest sites/dogtrail/agent-manifest.json --check
OK: these files are up to date:
  - sites/dogtrail/mungmap.network.json
  - sites/dogtrail/agent-mcp.json
  - sites/dogtrail/.well-known/nsdeploy.json
  - sites/dogtrail/.well-known/nsdeploy-agent.json
  - sites/dogtrail/bridge/action-bridge.html
  - sites/dogtrail/bridge/agent-manifest.json

$ node $SK/build_network.mjs sites/nightvet/nightvet.hocon --manifest sites/nightvet/agent-manifest.json --check
OK: these files are up to date:
  - sites/nightvet/nightvet.network.json
  - sites/nightvet/agent-mcp.json
  - sites/nightvet/.well-known/nsdeploy.json
  - sites/nightvet/.well-known/nsdeploy-agent.json
  - sites/nightvet/bridge/action-bridge.html
  - sites/nightvet/bridge/agent-manifest.json
```

No `ERROR:` and no `WARNING:` lines from either build.

## 2. Node tests

```
$ node --test "sites/dogtrail/tests/*.test.mjs"
ok 1 - the network is valid, has two agents and one front agent
ok 2 - the manifest matches the network and lists every action
ok 3 - only reads and undoable writes: nothing here claims to be irreversible
ok 4 - search_places filters by region, kind, word and free entry
ok 5 - a large dog is not offered a small-dogs-only area
ok 6 - check_visit_ready says no to an unregistered dog where registration is required
ok 7 - a record that states no rule comes back as check, never as yes
ok 8 - an unknown id is refused with a reason, not an exception
ok 9 - the walk list adds, reports and removes a place
ok 10 - a visit note is kept on the page and a too-short one is refused
ok 11 - the partner is declared with its origin and a consent label
ok 12 - the front agent is offered every website action as a tool
ok 13 - a scripted turn searches the list through the runtime and answers from the receipt
ok 14 - the front agent delegates the entry question to entry_desk, which runs the site's rule check
# tests 14
# pass 14
# fail 0

$ node --test "sites/nightvet/tests/*.test.mjs"
ok 1 - the network is valid and has one front agent
ok 2 - the manifest matches the network and lists every action
ok 3 - search_vets filters by province and by the 24-hour list
ok 4 - a district search returns only clinics whose address names it
ok 5 - get_vet explains what the 24-hour flag does and does not mean
ok 6 - an unknown clinic id is refused with a reason
# tests 6
# pass 6
# fail 0
```

The tests drive the real runtime objects (`ActionRegistry`, `AgentNetwork`, `validateNetwork`)
and the real page code, with the schema validation the browser applies.

## 3. Live partner checks

```
$ node $SK/check_partner.mjs https://nightvet.vercel.app/nightvet --origin https://mungmap.vercel.app
Read: https://nightvet.vercel.app/agent-manifest.json (200)
Read: https://nightvet.vercel.app/nightvet.network.json (200)
Read: https://nightvet.vercel.app/links.json (200)
Read: https://nightvet.vercel.app/bridge/action-bridge.html (200)
Read: https://nightvet.vercel.app/runtime/action-bridge.js (200)
Read: https://nightvet.vercel.app/bridge/agent-manifest.json (200)
Read: https://nightvet.vercel.app/bridge/bridge-actions.js (200)
…
OK: https://nightvet.vercel.app/nightvet can be called from https://mungmap.vercel.app.

$ node $SK/check_partner.mjs https://mungmap.vercel.app/mungmap
…
OK: https://mungmap.vercel.app/mungmap can be called from other sites.
```

## 4. CORS on the public files

```
$ curl -sI https://mungmap.vercel.app/agent-manifest.json | grep -i -E "^(HTTP|access-control)"
HTTP/2 200
access-control-allow-origin: *
$ curl -sI https://mungmap.vercel.app/mungmap.network.json | grep -i access-control
access-control-allow-origin: *
$ curl -sI https://nightvet.vercel.app/agent-manifest.json | grep -i access-control
access-control-allow-origin: *
$ curl -sI https://nightvet.vercel.app/nightvet.network.json | grep -i access-control
access-control-allow-origin: *
```

## 5. Browser check (headless Chromium, 390×844 and 1280×900)

Both live pages load with **no console errors**, render the place/clinic list from the data
file, open a place record with its entry verdict, and mount the runtime: *"7 website actions
connected"* on Mungmap, *"API key required"* until the visitor adds one. Screenshots:
`docs/shots/*-live-*.png`.

The one thing a headless check cannot do is a real model turn: that needs a provider key the
visitor supplies. Needed for the demo video:

1. open https://mungmap.vercel.app/ , expand **⚙ AI model settings**,
2. **Connect with Otari** or **Connect with OpenRouter**, or paste a provider key,
3. ask: *"Is there a free place near 양산 where I can take a large dog?"*, then
   *"Can my dog go into that one? She is 12 kg and registered."*, then
   *"Is there a 24-hour vet near there?"* — the last answer arrives after a consent card that
   names `nightvet.vercel.app`.
