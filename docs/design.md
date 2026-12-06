# Design notes

## The problem

A dog owner's question — "where can I take my dog right now?" — has no single owner. The
answer needs three different kinds of fact, each held by a different office, each changing at
its own speed:

1. **Where** a dog is allowed (municipal dog areas, cafés, rest stops) — a municipal notice.
2. **Whether this dog** is allowed in (animal registration, size split, fees, closed days) —
   printed once in that notice, rarely machine-readable.
3. **What if something goes wrong** (a clinic open at 02:00) — a licence record plus a
   separate national 24-hour list.

Today these are three websites with three search boxes, or one chatbot that quietly guesses.
The guess is the harm: "probably open" sends someone on a 40-minute drive at midnight.

## The bet

An agentic web fixes exactly this, and only if two things are true:

- **each site answers only for itself**, from its own record, and
- **composition happens in the visitor's browser**, where the visitor can see and approve each
  contact.

So the entry is two sites, not one: a place guide that owns the entry rules, and a clinic
desk that owns the night hours. Neither can pretend to know the other. Mungmap asks Nightvet
after a consent card that names the origin and shows the request.

## What makes it more than a chatbot on a directory

**The verdict is code, not prose.** `lib/places-core.js` turns one record and one dog into
`yes`, `check` or `no`, with a line per rule and the source's own words. Its governing rule:

> A fact the record does not state is `unknown`, and any `unknown` makes the verdict `check`.

That single rule is the product. It is why the agent is told never to upgrade `check` to
`yes`, why "check" always arrives with a phone number, and why the 24-hour clinic flag is
described as *a published notice, not a live status*. The model explains; it cannot decide.

**One copy of the rules, three callers.** `lib/places-core.js` is imported by the page
(`script.js`), by the assistant's actions (`site-actions.js`) and by the action bridge that
other agent sites load (`bridge/bridge-actions.js`). A visitor clicking a card and an agent
calling `check_visit_ready` get the same answer because they run the same function. The page's
own buttons call the same methods the actions wrap, too — so the manual path and the agent
path cannot drift apart.

**The bridge is the product surface for other agents.** Nightvet shares `search_vets`,
`get_vet` and a catalogue read with **every** site (`callerOrigins: ["*"]`), because those
reads return only what its public page already shows. That is deliberate: any personal agent,
on any site, can ask "is there a 24-hour clinic in 해운대구?" and get an id, an address and a
phone number, with no integration code from us. Mungmap shares the same way.

**Writes are honest about their scope.** The walk list and the visit notes live in the
visitor's `localStorage`. A static site with no server cannot publish a community report, so
the product does not pretend to: a note is *"a note for your next visit (stays in this
browser)"*, the action returns `where: "This browser only. No server received it."`, and the
assistant is told the same. The trade is deliberate — no fake community feed, and no action
marked `irreversible`, because nothing here commits an outside effect the visitor could not
take back.

## Architecture

```
sites/dogtrail/                       sites/nightvet/
  index.html  styles.css                index.html  styles.css
  script.js        page object          script.js        page object
   └ lib/places-core.js  ◄── data + rules ──┐          └ lib/vets-core.js
  site-actions.js   7 actions             site-actions.js  3 actions
  bridge/bridge-actions.js  4 shared reads  bridge/bridge-actions.js  3 shared reads
  mungmap.hocon → mungmap.network.json     nightvet.hocon → nightvet.network.json
  agent-manifest.json                      agent-manifest.json
  runtime/  (reference runtime copy)       runtime/
  tests/  (14)                             tests/  (6)
```

The network is authored as HOCON (the canonical form) and published as resolved JSON by the
challenge's `build_network.mjs`, which also validates it against the runtime's own parser and
writes the discovery files and the bridge page. Nothing generated is edited by hand.

Agent structure — one front agent plus one specialist where the job is genuinely separate:

| Agent | Owns | Delegates to |
| --- | --- | --- |
| `mungmap_guide` | finding places, the walk list, notes, the overall answer | `entry_desk`, Nightvet |
| `entry_desk` | one question: may this dog enter this place | — (uses `check_visit_ready`) |
| `nightvet_desk` | clinics by province, district, name, 24-hour list | — |

The specialist exists because the entry question has its own failure mode (turning silence
into permission) and its own shape of answer. Isolating it keeps that rule in one place
instead of buried in a long prompt.

## Privacy and identity

- No account, no cookie, no analytics, no site-owned model key, no server.
- The visitor's key stays in their browser and is sent only to the provider they chose.
- A partner receives the request text and nothing else: no history, no private context, no
  key. Requests are written by the agent to contain a district and a need, never a name.
- Public files hold no personal data. The dataset is facility and licence data only.
- The repository, the Vercel project and the Devpost account use the handle `wlgh9291-cmd`,
  not the entrant's legal name, so the public submission carries no personal identity beyond
  what the rules require.

## Deliberately out of scope (and why)

| Not built | Why |
| --- | --- |
| Live "open now" status | Neither source states it; computing it from hours strings would be a guess. Replaced by stated hours + phone number. |
| Community condition reports | Needs a server and moderation. A local-only note with a clear label is honest; a fake shared feed is not. |
| Booking / reservations | These are municipal facilities; no booking channel is published. |
| Veterinary advice | Nightvet gives logistics (address, phone, what to bring), never a diagnosis. |
| A publisher-funded model proxy | The spec allows it, but it is a server that spends money. BYOK only. |
| Third-party scripts | Fewer scripts means less that can read the visitor's key. |

## Next, if there is time before the deadline

1. Record the 2-minute demo: ask for a park → verdict → consent card → Nightvet answers.
2. Open a pull request adding both sites to `docs/agentic_websites.md`, so other entrants can
   call them.
3. A small shared tool for the community: a `check_visit_ready`-style rule engine as a
   drop-in module for any public-facility dataset, so the "silence is not permission" rule is
   reusable rather than ours alone.
4. Korean UI strings for the page chrome (the records are Korean already).
