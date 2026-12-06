// Registers Nightvet's operations with the agent runtime.
// agent-manifest.json loads this module through "actions.module". Only the names listed in
// "actions.agentTools" become model tools, called website_<name>.
import { App } from "./script.js";

class SiteActions {
  static registerActions(actions) {
    actions.register(SiteActions.readStateAction());
    actions.register(SiteActions.searchAction());
    actions.register(SiteActions.getVetAction());
  }

  static readStateAction() {
    return {
      name: "get_site_state",
      description: "Read this page's filters and the clinics they match (6 clinics with id, area, phone and 24-hour flag), plus the data source. Call it first in a turn about clinics: the visitor can change the filters while you talk.",
      effect: "read",
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      execute: SiteActions.readState,
    };
  }

  static readState() {
    return App.page.getState();
  }

  static searchAction() {
    return {
      name: "search_vets",
      description: "Search animal clinics by province, district, name, or for clinics registered as 24-hour. Returns ids with the address and phone number. Call it to find a clinic; then website_get_vet for one clinic's record.",
      effect: "read",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        properties: {
          sido: { type: "string", maxLength: 24, description: "A province exactly as the list uses it, such as 서울특별시 or 경기도. Omit for all." },
          district: { type: "string", maxLength: 24, description: "A district or town to look for in the address, such as 해운대구." },
          word: { type: "string", maxLength: 40, description: "A word from the clinic's name." },
          only24: { type: "boolean", description: "True for clinics on the national 24-hour list only." },
          limit: { type: "integer", minimum: 1, maximum: 20, description: "How many to return. Default 8." },
        },
      },
      execute: SiteActions.search,
    };
  }

  static search(args) {
    return App.page.search(args);
  }

  static getVetAction() {
    return {
      name: "get_vet",
      description: "Read one clinic's record by id: address, phone, province, and whether it is on the national 24-hour list, with what that flag does and does not mean.",
      effect: "read",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["id"],
        properties: { id: { type: "string", description: "Clinic id from website_search_vets." } },
      },
      execute: SiteActions.getVet,
    };
  }

  static getVet(args) {
    return App.page.getVet(args);
  }
}

export const registerActions = SiteActions.registerActions;
