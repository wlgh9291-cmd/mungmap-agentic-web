// The actions Mungmap shares with other agent sites, through its action bridge.
// The build names this file in bridge/agent-manifest.json. When another site's assistant
// calls Mungmap, the bridge loads it in a hidden frame on Mungmap's origin, which has no
// page. Only the names in the manifest's "actions.agentTools" reach a partner's agents.
//
// What is shared here is the published place list and its entry rules: the same facts
// this site's own page shows anyone. Nothing here can see the visitor's page, walk list
// or notes, and no write is shared.
import { loadPlaces, brief, query, visitReady } from "../lib/places-core.js";

const DATA_URL = new URL("../data/places.json", import.meta.url).href;

class BridgeActions {
  /**
   * Every site on the web may read this list: it is the public page's own data, and the
   * point of the site is that any personal agent can ask it where a dog can go.
   */
  static EVERY_SITE = ["*"];

  static registerActions(actions) {
    actions.register(BridgeActions.catalogueAction());
    actions.register(BridgeActions.searchAction());
    actions.register(BridgeActions.getPlaceAction());
    actions.register(BridgeActions.visitReadyAction());
  }

  static catalogueAction() {
    return {
      name: "get_site_state",
      description: "Read what Mungmap offers: a guide to places a dog can go in Korea (dog playgrounds, companion cafés, restaurants, highway rest stops, training centres) with the entry rules each place publishes. Returns the regions, the kinds of place and the data source. Changes nothing. Call it first when you do not know what this site covers.",
      effect: "read",
      availability: "bridge",
      callerOrigins: BridgeActions.EVERY_SITE,
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      execute: BridgeActions.catalogue,
    };
  }

  static async catalogue() {
    const { places, source } = await BridgeActions.data();
    return {
      site: "Mungmap",
      covers: "Places a dog can go in Korea, and each place's published entry rules.",
      total: places.length,
      regions: [...new Set(places.map((place) => place.zone).filter(Boolean))].sort(),
      kinds: [...new Set(places.map((place) => place.kind).filter(Boolean))].sort(),
      dataSource: source,
      next: "Call search_places with a region or a word, then check_visit_ready with the place id and the dog's size.",
    };
  }

  static searchAction() {
    return {
      name: "search_places",
      description: "Search Mungmap's dog-accessible places by region, kind of place, a word, or free entry. Returns ids with area, hours, fee and entry rules. Changes nothing.",
      effect: "read",
      availability: "bridge",
      callerOrigins: BridgeActions.EVERY_SITE,
      inputSchema: {
        type: "object",
        additionalProperties: false,
        properties: {
          query: { type: "string", maxLength: 60, description: "A word from the name, area, address or note." },
          zone: { type: "string", maxLength: 20, description: "A region group as the list uses it, for example 서울 or 부산·울산·경남." },
          kind: { type: "string", maxLength: 20, description: "지자체, 동반 카페, 동반 식당, 고속도로 휴게소, 훈련센터 or 용품·간식." },
          size: { type: "string", enum: ["small", "large"], description: "The dog's size, to leave out places whose stated rule excludes it." },
          freeOnly: { type: "boolean", description: "True for free entry only." },
          limit: { type: "integer", minimum: 1, maximum: 25, description: "How many to return. Default 10." },
        },
      },
      execute: BridgeActions.search,
    };
  }

  static async search(args = {}) {
    const { places } = await BridgeActions.data();
    const limit = Math.min(Math.max(Number(args.limit) || 10, 1), 25);
    const found = query(places, args);
    return {
      ok: true,
      total: found.total,
      returned: Math.min(limit, found.total),
      places: found.places.slice(0, limit).map((place) => brief(place)),
    };
  }

  static getPlaceAction() {
    return {
      name: "get_place",
      description: "Read one place's full published record by id: address, phone, hours, closed days, fees, who runs it, the source's note and the official page. Changes nothing.",
      effect: "read",
      availability: "bridge",
      callerOrigins: BridgeActions.EVERY_SITE,
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["id"],
        properties: { id: { type: "string", description: "Place id from search_places." } },
      },
      execute: BridgeActions.getPlace,
    };
  }

  static async getPlace(args = {}) {
    const { places } = await BridgeActions.data();
    const place = places.find((item) => item.id === args.id);
    if (!place) return { ok: false, reason: `No place with id "${args.id}". Search first.` };
    return { ok: true, place: { ...place, free: place.free === true } };
  }

  static visitReadyAction() {
    return {
      name: "check_visit_ready",
      description: "Check one place against a dog using only what the published record states: animal registration, size rule, hours and closed days. Returns verdict yes, check or no, one line per rule, and the facts. Changes nothing.",
      effect: "read",
      availability: "bridge",
      callerOrigins: BridgeActions.EVERY_SITE,
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["id"],
        properties: {
          id: { type: "string", description: "Place id from search_places." },
          size: { type: "string", enum: ["small", "large"], description: "The dog's size. Omit when unknown." },
          registered: { type: "boolean", description: "Whether the dog is registered. Omit when unknown." },
        },
      },
      execute: BridgeActions.visitReady,
    };
  }

  static async visitReady(args = {}) {
    const { places } = await BridgeActions.data();
    const place = places.find((item) => item.id === args.id);
    if (!place) return { ok: false, reason: `No place with id "${args.id}". Search first.` };
    const result = visitReady(place, { size: args.size, registered: args.registered });
    return { ok: true, placeId: place.id, place: place.name, ...result };
  }

  /** The public list, read once per frame. */
  static async data() {
    if (!BridgeActions.cache) {
      BridgeActions.cache = await loadPlaces(DATA_URL);
    }
    return BridgeActions.cache;
  }
}

BridgeActions.cache = null;

export const registerActions = BridgeActions.registerActions;
