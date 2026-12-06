// Nightvet's page: the clinic list and its search. The page's own buttons and forms call
// these methods, and site-actions.js wraps the same methods for the assistant and for other
// agent sites.

import { brief, leads, loadVets, query } from "./lib/vets-core.js";

const DATA_URL = new URL("./data/vets.json", import.meta.url).href;

/** Nightvet, the page this one belongs to. Changed with scripts/set-partner.mjs. */
const PARTNER = { name: "Mungmap", page: "https://mungmap.vercel.app/" };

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
    this.vets = [];
    this.byId = new Map();
    this.source = null;
    this.loaded = null;
    this.filters = { sido: "", district: "", word: "", only24: false };
    this.shown = 10;
    this.openId = null;
  }

  ready() {
    if (!this.loaded) this.loaded = this.boot();
    return this.loaded;
  }

  async boot() {
    try {
      const data = await loadVets(DATA_URL);
      this.vets = data.vets;
      this.source = data.source;
      for (const vet of this.vets) this.byId.set(vet.id, vet);
    } catch (error) {
      console.error("Could not load the clinic list", error);
      const count = document.getElementById("count");
      if (count) count.textContent = "The clinic list could not load. Reload the page to try again.";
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

  getState() {
    const found = this.query({});
    return {
      site: "Nightvet",
      filters: { ...this.filters },
      matches: found.total,
      clinics: leads(found.vets).slice(0, 6).map((vet) => brief(vet)),
      dataSource: this.source,
      partners: [{ name: PARTNER.name, page: PARTNER.page, what: "places a dog can go in Korea, with each place's entry rules" }],
    };
  }

  query(args = {}) {
    return query(this.vets, {
      sido: args.sido ?? this.filters.sido,
      district: args.district ?? this.filters.district,
      word: args.word ?? this.filters.word,
      only24: args.only24 ?? this.filters.only24,
    });
  }

  search(args = {}) {
    const limit = Math.min(Math.max(Number(args.limit) || 8, 1), 20);
    const found = this.query(args);
    return {
      ok: true,
      total: found.total,
      returned: Math.min(limit, found.total),
      clinics: leads(found.vets).slice(0, limit).map((vet) => brief(vet)),
      note: found.total === 0 ? "No clinic in this list matches. Try a neighbouring district, or uncheck 24-hour only." : undefined,
    };
  }

  getVet(args = {}) {
    const vet = this.byId.get(String(args.id || ""));
    if (!vet) return { ok: false, reason: `No clinic with id "${args.id}". Call search_vets first.` };
    return {
      ok: true,
      clinic: {
        ...brief(vet),
        hours: vet.hours || null,
        open24hMeaning: vet.h24 === 1
          ? "This clinic appears on the national list of clinics that report 24-hour service. That is a published notice, not a live status: call before you drive."
          : "This clinic does not appear on the 24-hour list. Its night hours are not published here.",
      },
    };
  }

  fillSelects() {
    const sidos = [...new Set(this.vets.map((vet) => vet.sido).filter(Boolean))].sort();
    const select = document.getElementById("sido");
    for (const sido of sidos) select.append(el("option", { value: sido, text: sido }));
  }

  wire() {
    const form = document.getElementById("filters");
    const read = () => {
      this.filters = {
        sido: document.getElementById("sido").value,
        district: document.getElementById("district").value,
        word: document.getElementById("word").value,
        only24: document.getElementById("only24").checked,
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
    document.getElementById("detail-close").addEventListener("click", () => {
      this.openId = null;
      document.getElementById("detail-panel").hidden = true;
    });
  }

  render() {
    this.renderResults();
    if (this.openId) this.renderDetail();
  }

  renderResults() {
    const list = document.getElementById("results");
    if (!list) return;
    const found = leads(this.query({}).vets);
    list.replaceChildren();
    for (const vet of found.slice(0, this.shown)) list.append(this.card(vet));
    document.getElementById("count").textContent = found.length === 0
      ? "No clinic matches these filters."
      : `Showing ${Math.min(this.shown, found.length)} of ${found.length} clinics`;
    document.getElementById("more").hidden = found.length <= this.shown;
  }

  card(vet) {
    const meta = [vet.sido && vet.sigungu ? `${vet.sido} ${vet.sigungu}` : vet.sido, vet.tel].filter(Boolean);
    const badges = el("span", { class: "badges" });
    badges.append(el("span", { class: vet.h24 === 1 ? "badge badge-24" : "badge", text: vet.h24 === 1 ? "Registered 24-hour" : "Hours not published" }));
    return el("li", { class: "clinic" },
      el("button", { type: "button", class: "clinic-open", onclick: () => this.open(vet.id) },
        el("span", { class: "clinic-name", text: vet.name }),
        el("span", { class: "clinic-meta", text: meta.join(" · ") }),
      ),
      badges,
    );
  }

  open(id) {
    this.openId = id;
    this.renderDetail();
    document.getElementById("detail-panel").hidden = false;
    document.getElementById("detail-panel").scrollIntoView({ behavior: "smooth", block: "start" });
  }

  renderDetail() {
    const box = document.getElementById("detail");
    const vet = this.openId ? this.byId.get(this.openId) : null;
    if (!box || !vet) return;
    document.getElementById("detail-title").textContent = vet.name;
    const facts = el("dl", { class: "facts" });
    const rows = [
      ["Address", vet.addr],
      ["Phone", vet.tel],
      ["Province", vet.sido],
      ["24-hour", vet.h24 === 1 ? "Registered on the national 24-hour list" : "Not on the 24-hour list"],
      ["Published hours", vet.hours],
    ];
    for (const [label, value] of rows) {
      if (!value) continue;
      facts.append(el("dt", { text: label }), el("dd", { text: value }));
    }
    const actions = el("div", { class: "detail-actions" });
    if (vet.tel) actions.append(el("a", { class: "call", href: `tel:${vet.tel.replace(/\s/g, "")}`, text: `Call ${vet.tel}` }));
    actions.append(el("a", { class: "map", href: `https://map.kakao.com/?q=${encodeURIComponent(vet.name)}`, rel: "noopener", target: "_blank", text: "Find it on the map" }));
    const caveat = el("p", { class: "fine" }, vet.h24 === 1
      ? "The 24-hour flag is a published notice, not a live status. Call before you drive."
      : "This clinic is not on the 24-hour list. Its night hours are not published here, so call first.");
    box.replaceChildren(facts, actions, caveat);
  }
}

/** The site's page object. `App.page` is the one instance the page and the actions share. */
export class App {
  static page = new Page();
}
