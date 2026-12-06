# Mungmap + Nightvet — an open agentic web for dog owners

Two independent websites that publish their own agent networks, answer in the visitor's
browser on the visitor's own model key, and — after the visitor approves a consent card —
ask each other.

- **Mungmap** — https://mungmap.vercel.app — *Where can my dog go today?* Dog playgrounds,
  companion cafés and restaurants, highway rest stops and training grounds across Korea,
  each checked against the entry rules its own record publishes (animal registration, size
  split, hours, closed days).
- **Nightvet** — https://nightvet.vercel.app — *It is late. Where do I take my dog?* Animal
  clinics in Korea, including the ones on the national list that reports 24-hour service,
  with the phone number first.

Entry for the [Open Agentic Web Challenge](https://cognizant-agenticweb.devpost.com/)
(Cognizant, with Cognizant AI Lab, MIT Media Lab's NANDA, Mozilla and AWS). Built to the
[minimum viable specification, MVP Profile 0.3](https://github.com/cognizant-ai-labs/agentic-web/blob/main/docs/worldwide_agentic_web_mvp_spec.md).

## Why two sites

The facts a dog owner needs are held by different offices and change at different speeds: a
playground's entry rules are a municipal notice, a clinic's night hours are a licence
record, and neither office can answer for the other. A single chatbot has to pretend to know
both. Here each site answers only for itself, publishes what it knows as JSON, and the
visitor's browser composes the answer — with the visitor deciding, once per contact, whether
the two sites may talk.

```
 visitor's browser
 ┌──────────────────────────────────────────────────────────┐
 │  mungmap.vercel.app                                      │
 │   mungmap_guide ── delegation ──► entry_desk             │
 │        │                          (reads entry rules)    │
 │        │ website_* actions  ──►  the visitor's page       │
 │        │                                                  │
 │        └── consent card ──►  nightvet.vercel.app/nightvet │
 │                                (its network runs here,    │
 │                                 on the same key, with the  │
 │                                 reads it shares)          │
 └──────────────────────────────────────────────────────────┘
```

## What is in the box

| Path | What it is |
| --- | --- |
| `sites/dogtrail/` | Mungmap: page, page script, `lib/places-core.js` (data + rules), site actions, action bridge, `mungmap.hocon` (network source), published `mungmap.network.json`, manifest, tests |
| `sites/nightvet/` | Nightvet: the same shape, with `nightvet.hocon` and its own shared reads |
| `scripts/set-partner.mjs` | Points the two sites at each other, for loopback or for live URLs |
| `scripts/deploy.py` | Static deploy to Vercel through its REST API, with no CLI |
| `docs/` | Specification notes, design decisions, conformance evidence and screenshots |

`sites/*/tests/scripted_model.mjs` is copied unchanged from the challenge repository
(`skills/agentify-website/templates/tests/`, Apache-2.0); everything else here is ours.

Each site publishes exactly what the specification asks for:

| File | Purpose |
| --- | --- |
| `agent-manifest.json` | Names the network, its front agent and the file that holds the resolved network; lists the site's actions, `allowed_peers`, the BYOK router and deployment metadata |
| `<network>.network.json` | The portable, data-only Neuro SAN network: agents, instructions, JSON Schema inputs, and the tools each may call |
| `links.json`, `agent-mcp.json`, `.well-known/nsdeploy*.json` | Discovery metadata a caller or registry may read |
| `bridge/action-bridge.html` + `bridge/bridge-actions.js` | How another agent site reads this site's data, in a hidden frame on this site's origin |
| `runtime/` | The browser runtime (unmodified copy of the reference runtime in the challenge's `agentify-website` skill) |

## Run it locally

Needs Node.js 22 or newer, and two ports (they are two different origins).

```shell
# the challenge repository, for the build and check scripts
git clone --depth 1 https://github.com/cognizant-ai-labs/agentic-web.git ../agentic-web
SK=../agentic-web/skills/agentify-website/scripts

node $SK/build_network.mjs sites/dogtrail/mungmap.hocon --manifest sites/dogtrail/agent-manifest.json
node $SK/build_network.mjs sites/nightvet/nightvet.hocon --manifest sites/nightvet/agent-manifest.json

node $SK/serve_site.mjs sites/dogtrail --port 8080 &
node $SK/serve_site.mjs sites/nightvet --port 8081 &
# open http://127.0.0.1:8080/ and http://127.0.0.1:8081/
```

The sites ship pointing at the loopback pair. `node scripts/set-partner.mjs local` puts them
back; `node scripts/set-partner.mjs https://nightvet.example https://mungmap.example` points
them at live hosts (then rebuild and redeploy).

Check them the way another agent site sees them:

```shell
node $SK/check_partner.mjs https://nightvet.vercel.app/nightvet --origin https://mungmap.vercel.app
node $SK/check_partner.mjs https://mungmap.vercel.app/mungmap
node --test "sites/dogtrail/tests/*.test.mjs"
node --test "sites/nightvet/tests/*.test.mjs"
```

## How the assistant works, and what it will not do

- **Facts come from the site's own code.** `search_places`, `get_place`, `check_visit_ready`,
  `search_vets` and `get_vet` are registered site actions; the model reads their results and
  may not invent a place, an hour, a fee or a verdict.
- **The entry verdict is computed, not written by the model.** `lib/places-core.js` reads the
  record's own fields and returns `yes`, `check` or `no` with one line per rule. A rule the
  source does not state is `unknown`, which makes the verdict `check`. The assistant is told
  never to turn `check` into `yes`.
- **Nothing here is a live status.** A 24-hour clinic flag is a published notice; opening
  hours are stated hours. Both the page and the agent say so and give the phone number.
- **Writes stay in the visitor's browser.** The walk list and visit notes are that visitor's
  own, kept in `localStorage`; the sites have no server, no account and no analytics. Both
  are undoable, which is why no action is marked `irreversible` — nothing on either site
  commits an outside effect that the visitor could not take back.
- **The key never leaves the visitor's browser except to their own provider.** There is no
  site-funded model call, no proxy, and no key in any published file. The network and its
  instructions are public by design; they hold no secret.
- **A partner gets the request text and nothing else.** No chat history, no private context,
  no key. Nightvet runs in the visitor's browser on the visitor's router.

## Data and its limits

- Places: compiled from municipal dog-playground notices and the Ministry of the Interior's
  animal-related licence data, last checked 2026-12-03. 458 records.
- Clinics: Ministry of the Interior animal-hospital licences, with the 24-hour flag from the
  national animal-protection system's published list. Base date 2026-12-03. 5,505 records,
  125 flagged 24-hour.
- Hours, fees and rules change without notice. Every record carries its own source note and,
  where the source has one, the phone number and the official page. The page does not
  compute "open now"; it says what the record states.

The data is offered as-is, without warranty, and is not veterinary advice.

## Licence

Code: MIT. Place and clinic records: derived from Korean public data; see each data file's
`source` block for the upstream list.
