// Mungmap's page: the place list, the visit check, the walk list.
//
// The page's own buttons and forms call these methods, and site-actions.js wraps the
// same methods for the assistant, so the manual page and the agent always share one set
// of rules. Nothing here invents a fact: every answer is computed from data/places.json,
// and a rule the source does not state is reported as unknown, never as allowed.

import { brief, loadPlaces, query, visitReady } from "./lib/places-core.js";

const DATA_URL = new URL("./data/places.json", import.meta.url).href;
const STORE_KEY = "mungmap.local.v1";

/** Nightvet, the second agentic site this one asks about vets. Changed with scripts/set-partner.mjs. */
const PARTNER = { name: "Nightvet", page: "https://nightvet.vercel.app/" };

/** Small helper for building elements without innerHTML (the page runs under Trusted Types). */
function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (value === undefined || value === null || value === false) continue;
    if (key === "class") node.className = value;
    else if (key === "text") node.textContent = value;
    else if (key.startsWith("on") && typeof value === "function") {
      node.addEventListener(key.slice(2).toLowerCase(), value);
    } else node.setAttribute(key, value === true ? "" : String(value));
  }
  for (const child of children.flat()) {
    if (child === null || child === undefined || child === false) continue;
    node.append(child instanceof Node ? child : document.createTextNode(String(child)));
  }
  return node;
}


class Page {
  constructor() {
    this.places = [];
    this.byId = new Map();
    this.source = null;
    this.loaded = null;
    this.filters = { q: "", zone: "", kind: "", size: "", registered: false, freeOnly: false };
    this.walklist = [];
    this.notes = [];
    this.version = 0;
    this.shown = 10;
    this.openId = null;
  }

  /** Load the data and wire the page once. Safe to call more than once. */
  ready() {
    if (!this.loaded) this.loaded = this.boot();
    return this.loaded;
  }

  async boot() {
    this.restore();
    try {
      const data = await loadPlaces(DATA_URL);
      this.places = data.places;
      this.source = data.source;
      for (const place of this.places) this.byId.set(place.id, place);
    } catch (error) {
      console.error("Could not load the place list", error);
      const count = document.getElementById("count");
      if (count) count.textContent = "The place list could not load. Reload the page to try again.";
      return this;
    }
    if (typeof document !== "undefined") {
      this.fillSelects();
      this.wire();
      this.render();
      const partnerLink = document.getElementById("partner-link");
      if (partnerLink) partnerLink.href = PARTNER.page;
    }
    return this;
  }

  // ---------------------------------------------------------------- state

  restore() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORE_KEY) || "{}");
      this.walklist = Array.isArray(saved.walklist) ? saved.walklist.filter((id) => typeof id === "string") : [];
      this.notes = Array.isArray(saved.notes) ? saved.notes.slice(0, 50) : [];
      this.version = Number.isInteger(saved.version) ? saved.version : this.walklist.length + this.notes.length;
    } catch {
      this.walklist = [];
      this.notes = [];
    }
  }

  save() {
    this.version += 1;
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify({ walklist: this.walklist, notes: this.notes, version: this.version }));
    } catch {
      // Private mode: the page still works for this visit.
    }
  }

  /** What the assistant reads before answering. Small on purpose. */
  getState() {
    const results = this.query({}).places.slice(0, 6).map((place) => this.brief(place));
    return {
      site: "Mungmap",
      dog: { size: this.filters.size || null, registered: this.filters.registered || null },
      filters: { ...this.filters },
      matches: this.query({}).total,
      results,
      walklist: this.walklist.map((id) => {
        const place = this.byId.get(id);
        return place ? { id: place.id, name: place.name, area: place.area } : { id };
      }),
      visitNotes: this.notes.slice(0, 3).map((note) => {
        const place = this.byId.get(note.id);
        return { place: place ? place.name : note.id, note: note.note, at: note.at };
      }),
      dataSource: this.source,
      partners: [{ name: PARTNER.name, page: PARTNER.page, what: "24-hour and emergency vet clinics in Korea" }],
      version: this.version,
    };
  }

  brief(place) {
    return brief(place);
  }

  // ---------------------------------------------------------------- queries

  /** Filter the list with the page's own filters, plus anything the call adds. */
  query(args = {}) {
    return query(this.places, {
      query: args.query ?? this.filters.q,
      zone: args.zone ?? this.filters.zone,
      kind: args.kind ?? this.filters.kind,
      size: args.size ?? this.filters.size,
      freeOnly: args.freeOnly ?? this.filters.freeOnly,
    });
  }

  search(args = {}) {
    const limit = Math.min(Math.max(Number(args.limit) || 12, 1), 25);
    const found = this.query(args);
    return {
      ok: true,
      total: found.total,
      returned: Math.min(limit, found.total),
      places: found.places.slice(0, limit).map((place) => this.brief(place)),
      note: found.total === 0 ? "Nothing in the list matches these filters. Try another region or word, or clear a filter." : undefined,
    };
  }

  getPlace(args = {}) {
    const place = this.byId.get(String(args.id || ""));
    if (!place) return { ok: false, reason: `No place with id "${args.id}". Call search_places first and use an id from its results.` };
    return {
      ok: true,
      place: {
        ...place,
        free: place.free === true,
        latestNotes: this.notes.filter((note) => note.id === place.id).slice(0, 3),
        inWalkList: this.walklist.includes(place.id),
      },
      version: this.version,
    };
  }

  /**
   * Decide whether this dog may go in, using only what the record states.
   * A rule the source does not state comes back as "unknown", never as allowed.
   */
  checkVisitReady(args = {}) {
    const place = this.byId.get(String(args.id || ""));
    if (!place) return { ok: false, reason: `No place with id "${args.id}". Call search_places first.` };
    const result = visitReady(place, {
      size: ["small", "large"].includes(args.size) ? args.size : this.filters.size || null,
      registered: typeof args.registered === "boolean" ? args.registered : (this.filters.registered ? true : null),
    });
    return { ok: true, placeId: place.id, place: place.name, ...result, version: this.version };
  }

  // ---------------------------------------------------------------- writes

  addToWalkList(args = {}) {
    const place = this.byId.get(String(args.id || ""));
    if (!place) return { ok: false, reason: `No place with id "${args.id}". Call search_places first.` };
    if (this.walklist.includes(place.id)) {
      return { ok: true, alreadyThere: true, walklist: this.walklistSummary(), version: this.version };
    }
    this.walklist.push(place.id);
    this.save();
    this.renderWalkList();
    return { ok: true, added: place.name, walklist: this.walklistSummary(), version: this.version };
  }

  removeFromWalkList(args = {}) {
    const id = String(args.id || "");
    const index = this.walklist.indexOf(id);
    if (index === -1) return { ok: false, reason: `"${id}" is not on the walk list.` };
    this.walklist.splice(index, 1);
    this.save();
    this.renderWalkList();
    return { ok: true, walklist: this.walklistSummary(), version: this.version };
  }

  /** Keep a note about a visit. It stays in this browser: there is no server and no account. */
  logVisitNote(args = {}) {
    const place = this.byId.get(String(args.id || ""));
    if (!place) return { ok: false, reason: `No place with id "${args.id}". Call search_places first.` };
    const note = String(args.note || "").trim();
    if (note.length < 3) return { ok: false, reason: "The note is too short to be useful.", field: "note" };
    if (note.length > 300) return { ok: false, reason: "Keep the note under 300 characters.", field: "note" };
    this.notes.unshift({ id: place.id, note, at: new Date().toISOString() });
    this.notes = this.notes.slice(0, 50);
    this.save();
    this.renderDetail();
    return { ok: true, saved: { place: place.name, note }, where: "This browser only. No server received it.", version: this.version };
  }

  walklistSummary() {
    return this.walklist.map((id) => {
      const place = this.byId.get(id);
      return { id, name: place ? place.name : id, area: place ? place.area : null };
    });
  }

  // ---------------------------------------------------------------- page

  fillSelects() {
    const zones = [...new Set(this.places.map((place) => place.zone).filter(Boolean))].sort();
    const kinds = [...new Set(this.places.map((place) => place.kind).filter(Boolean))].sort();
    const zoneSelect = document.getElementById("zone");
    const kindSelect = document.getElementById("kind");
    for (const zone of zones) zoneSelect.append(el("option", { value: zone, text: zone }));
    const labels = {
      "지자체": "Municipal dog area (지자체)",
      "동반 카페": "Dog-friendly café (동반 카페)",
      "동반 식당": "Dog-friendly restaurant (동반 식당)",
      "고속도로 휴게소": "Highway rest stop (고속도로 휴게소)",
      "훈련센터": "Training centre (훈련센터)",
      "용품·간식": "Pet supply shop (용품·간식)",
      "펜션·숙소": "Guesthouse (펜션·숙소)",
    };
    for (const kind of kinds) kindSelect.append(el("option", { value: kind, text: labels[kind] || kind }));
  }

  wire() {
    const form = document.getElementById("filters");
    const read = () => {
      this.filters = {
        q: document.getElementById("q").value,
        zone: document.getElementById("zone").value,
        kind: document.getElementById("kind").value,
        size: document.getElementById("size").value,
        registered: document.getElementById("registered").checked,
        freeOnly: document.getElementById("freeOnly").checked,
      };
      this.shown = 10;
      this.render();
    };
    form.addEventListener("input", read);
    form.addEventListener("change", read);
    form.addEventListener("submit", (event) => event.preventDefault());
    document.getElementById("more").addEventListener("click", () => {
      this.shown += 10;
      this.renderResults();
    });
    document.getElementById("detail-close").addEventListener("click", () => this.closeDetail());
    this.renderWalkList();
  }

  render() {
    if (typeof document === "undefined") return;
    this.renderResults();
    this.renderWalkList();
    if (this.openId) this.renderDetail();
  }

  renderResults() {
    const list = document.getElementById("results");
    const count = document.getElementById("count");
    const more = document.getElementById("more");
    if (!list) return;
    const found = this.query({});
    list.replaceChildren();
    for (const place of found.places.slice(0, this.shown)) list.append(this.card(place));
    count.textContent = found.total === 0
      ? "No place matches these filters. Try another region, or clear a filter."
      : `Showing ${Math.min(this.shown, found.total)} of ${found.total} places`;
    more.hidden = found.total <= this.shown;
  }

  card(place) {
    const meta = [place.area, place.kind, place.hours, place.free ? "Free" : (place.feeDog || place.feeHuman)]
      .filter(Boolean);
    const button = el("button", { type: "button", class: "place-open", onclick: () => this.openPlace(place.id) },
      el("span", { class: "place-name", text: place.name }),
      el("span", { class: "place-meta", text: meta.join(" · ") }),
    );
    const badges = el("span", { class: "badges" });
    if (place.reg && /필수/.test(place.reg)) badges.append(el("span", { class: "badge badge-reg", text: "Registration required" }));
    if (place.split) badges.append(el("span", { class: "badge", text: place.split.length > 28 ? `${place.split.slice(0, 28)}…` : place.split }));
    if (place.free) badges.append(el("span", { class: "badge badge-free", text: "Free" }));
    if (this.walklist.includes(place.id)) badges.append(el("span", { class: "badge badge-saved", text: "On your list" }));
    return el("li", { class: "place" }, button, badges);
  }

  openPlace(id) {
    this.openId = id;
    this.renderDetail();
    document.getElementById("detail-panel").hidden = false;
    document.getElementById("detail-panel").scrollIntoView({ behavior: "smooth", block: "start" });
  }

  closeDetail() {
    this.openId = null;
    document.getElementById("detail-panel").hidden = true;
  }

  renderDetail() {
    if (typeof document === "undefined") return;
    const box = document.getElementById("detail");
    const place = this.openId ? this.byId.get(this.openId) : null;
    if (!box || !place) return;
    document.getElementById("detail-title").textContent = place.name;
    const facts = el("dl", { class: "facts" });
    const rows = [
      ["Address", place.addr],
      ["Kind", place.kind],
      ["Hours", place.hours || "Not in the source"],
      ["Closed days", place.closed],
      ["Entry fee", place.feeHuman || place.feeDog || (place.free ? "Free" : null)],
      ["Registration", place.reg],
      ["Size rule", place.split],
      ["Phone", place.tel],
      ["Run by", place.owner],
    ];
    for (const [label, value] of rows) {
      if (!value) continue;
      facts.append(el("dt", { text: label }), el("dd", { text: value }));
    }
    const check = el("div", { class: "verdict" });
    const verdict = this.checkVisitReady({ id: place.id });
    check.append(
      el("p", { class: `verdict-line verdict-${verdict.verdict}`, text: verdict.answer }),
      el("ul", { class: "checks" }, verdict.checks.map((item) =>
        el("li", { class: `check-${item.status}` }, el("strong", { text: `${item.rule}: ` }), item.detail))),
    );
    const actions = el("div", { class: "detail-actions" });
    const onList = this.walklist.includes(place.id);
    actions.append(el("button", {
      type: "button",
      class: onList ? "secondary" : "primary",
      onclick: () => {
        if (onList) this.removeFromWalkList({ id: place.id });
        else this.addToWalkList({ id: place.id });
        this.render();
      },
    }, onList ? "Remove from my walk list" : "Add to my walk list"));

    const noteForm = el("form", { class: "note-form" },
      el("label", { for: "note-text", text: "A note for your next visit (stays in this browser)" }),
      el("textarea", { id: "note-text", name: "note", rows: "2", maxlength: "300", placeholder: "예: 물놀이터 11월부터 잠김, 주차장 만차" }),
      el("button", { type: "submit", class: "secondary" }, "Save note"),
    );
    noteForm.addEventListener("submit", (event) => {
      event.preventDefault();
      const note = noteForm.querySelector("textarea").value;
      const saved = this.logVisitNote({ id: place.id, note });
      if (saved.ok) noteForm.reset();
      else noteForm.querySelector("textarea").setCustomValidity(saved.reason);
    });

    const notes = this.notes.filter((note) => note.id === place.id).slice(0, 3);
    const noteList = notes.length
      ? el("ul", { class: "my-notes" }, notes.map((note) =>
        el("li", {}, el("time", { datetime: note.at, text: new Date(note.at).toLocaleDateString() }), " ", note.note)))
      : null;

    const links = el("p", { class: "detail-links" });
    if (place.tel) links.append(el("a", { href: `tel:${place.tel.replace(/\s/g, "")}`, text: `Call ${place.tel}` }));
    if (place.officialUrl) links.append(" ", el("a", { href: place.officialUrl, rel: "noopener", target: "_blank", text: "Official page" }));

    box.replaceChildren(facts, check, actions, noteForm, ...(noteList ? [noteList] : []), links);
  }

  renderWalkList() {
    if (typeof document === "undefined") return;
    const list = document.getElementById("walklist");
    const empty = document.getElementById("walklist-empty");
    if (!list) return;
    list.replaceChildren();
    for (const entry of this.walklistSummary()) {
      list.append(el("li", {},
        el("button", { type: "button", class: "link", onclick: () => this.openPlace(entry.id) }, entry.name),
        entry.area ? el("span", { class: "place-meta", text: ` · ${entry.area}` }) : null,
        el("button", { type: "button", class: "link remove", onclick: () => { this.removeFromWalkList({ id: entry.id }); this.render(); } }, "Remove"),
      ));
    }
    empty.hidden = this.walklist.length > 0;
  }
}

/** The site's page object. `App.page` is the one instance the page and the actions share. */
export class App {
  static page = new Page();
}
