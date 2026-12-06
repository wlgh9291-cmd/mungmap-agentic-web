// The actions Nightvet shares with other agent sites, through its action bridge.
// These return only what this site's own page shows anyone: a clinic's name, address,
// phone number and the published 24-hour flag. Nothing personal, and no write.
import { brief, leads, loadVets, query } from "../lib/vets-core.js";

const DATA_URL = new URL("../data/vets.json", import.meta.url).href;

class BridgeActions {
  /** Any site may ask this list: it is public licence data, and a guide like Munnmap should be able to reach it. */
  static EVERY_SITE = ["*"];

  static registerActions(actions) {
    actions.register(BridgeActions.catalogueAction());
    actions.register(BridgeActions.searchAction());
    actions.register(BridgeActions.getVetAction());
  }

  static catalogueAction() {
    return {
      name: "get_site_state",
      description: "Read what Nightvet offers: animal clinics in Korea, with the ones on the national 24-hour list named, and the data source. Changes nothing. Call it first when you do not know what this site covers.",
      effect: "read",
      availability: "bridge",
      callerOrigins: BridgeActions.EVERY_SITE,
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      execute: BridgeActions.catalogue,
    };
  }

  static async catalogue() {
    const { vets, source, h24 } = await BridgeActions.data();
    return {
      site: "Nightvet",
      covers: "Animal clinics in Korea, including those registered on the national 24-hour list.",
      total: vets.length,
      registered24h: h24,
      provinces: [...new Set(vets.map((vet) => vet.sido).filter(Boolean))].sort(),
      dataSource: source,
      next: "Call search_vets with a province and district; use only24 for the night list.",
    };
  }

  static searchAction() {
    return {
      name: "search_vets",
      description: "Search animal clinics by province, district, name, or for the ones registered as 24-hour. Returns ids with address and phone number. Changes nothing.",
      effect: "read",
      availability: "bridge",
      callerOrigins: BridgeActions.EVERY_SITE,
      inputSchema: {
        type: "object",
        additionalProperties: false,
        properties: {
          sido: { type: "string", maxLength: 24, description: "A province as the list uses it, such as 서울특별시 or 경기도." },
          district: { type: "string", maxLength: 24, description: "A district or town in the address, such as 해운대구." },
          word: { type: "string", maxLength: 40, description: "A word from the clinic's name." },
          only24: { type: "boolean", description: "True for the 24-hour list only." },
          limit: { type: "integer", minimum: 1, maximum: 20, description: "How many to return. Default 8." },
        },
      },
      execute: BridgeActions.search,
    };
  }

  static async search(args = {}) {
    const { vets } = await BridgeActions.data();
    const limit = Math.min(Math.max(Number(args.limit) || 8, 1), 20);
    const found = query(vets, args);
    return {
      ok: true,
      total: found.total,
      returned: Math.min(limit, found.total),
      clinics: leads(found.vets).slice(0, limit).map((vet) => brief(vet)),
    };
  }

  static getVetAction() {
    return {
      name: "get_vet",
      description: "Read one clinic's record by id: address, phone, province, and whether it is on the national 24-hour list. Changes nothing.",
      effect: "read",
      availability: "bridge",
      callerOrigins: BridgeActions.EVERY_SITE,
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["id"],
        properties: { id: { type: "string", description: "Clinic id from search_vets." } },
      },
      execute: BridgeActions.getVet,
    };
  }

  static async getVet(args = {}) {
    const { vets } = await BridgeActions.data();
    const vet = vets.find((item) => item.id === args.id);
    if (!vet) return { ok: false, reason: `No clinic with id "${args.id}". Search first.` };
    return {
      ok: true,
      clinic: {
        ...brief(vet),
        hours: vet.hours || null,
        open24hMeaning: vet.h24 === 1
          ? "On the national list of clinics that report 24-hour service. A published notice, not a live status: call first."
          : "Not on the 24-hour list. Night hours are not published here.",
      },
    };
  }

  static async data() {
    if (!BridgeActions.cache) {
      BridgeActions.cache = await loadVets(DATA_URL);
    }
    return BridgeActions.cache;
  }
}

BridgeActions.cache = null;

export const registerActions = BridgeActions.registerActions;
