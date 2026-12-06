// Registers Mungmap's operations with the agent runtime.
// agent-manifest.json loads this module through "actions.module". Only the names listed in
// "actions.agentTools" become model tools, called website_<name>.
//
// Each action wraps a method on App.page, the object the page's own buttons and forms
// call, so the assistant and the page always follow the same rules.
import { App } from "./script.js";

class SiteActions {
  static registerActions(actions) {
    actions.register(SiteActions.readStateAction());
    actions.register(SiteActions.searchAction());
    actions.register(SiteActions.getPlaceAction());
    actions.register(SiteActions.visitReadyAction());
    actions.register(SiteActions.addAction());
    actions.register(SiteActions.removeAction());
    actions.register(SiteActions.noteAction());
  }

  static readStateAction() {
    return {
      name: "get_site_state",
      description: "Read this page's current filters, the dog the visitor described, the place list it matches (6 places, with id, hours, fee and entry rules), the visitor's walk list and their latest visit notes. Call it first in a turn that asks about places or the walk list, and again before adding to the list: the visitor can change the page while you talk.",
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
      name: "search_places",
      description: "Search dog playgrounds, companion cafés, rest stops and training centres by region, kind of place, a word, or free entry. Returns ids and short facts, never long notes. Call it to find candidates; then website_get_place for one place's details, or website_check_visit_ready to decide whether this dog may go in.",
      effect: "read",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        properties: {
          query: { type: "string", maxLength: 60, description: "A word to look for in the name, area, address or note, such as a district or '물놀이'." },
          zone: { type: "string", maxLength: 20, description: "A region group exactly as the list uses it, for example 서울 or 부산·울산·경남. Omit for all." },
          kind: { type: "string", maxLength: 20, description: "A kind exactly as the list uses it: 지자체, 동반 카페, 동반 식당, 고속도로 휴게소, 훈련센터, 용품·간식. Omit for all." },
          size: { type: "string", enum: ["small", "large"], description: "The dog's size, to leave out places that exclude it by a stated rule. Omit when unknown." },
          freeOnly: { type: "boolean", description: "True for free entry only." },
          limit: { type: "integer", minimum: 1, maximum: 25, description: "How many to return. Default 12." },
        },
      },
      execute: SiteActions.search,
    };
  }

  static search(args) {
    return App.page.search(args);
  }

  static getPlaceAction() {
    return {
      name: "get_place",
      description: "Read one place's full record by id: address, phone, hours, closed days, fees, who runs it, the source's note, the official page, and the visitor's own notes for it. Use an id from website_search_places or website_get_site_state.",
      effect: "read",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["id"],
        properties: { id: { type: "string", description: "Place id, such as dp-12." } },
      },
      execute: SiteActions.getPlace,
    };
  }

  static getPlace(args) {
    return App.page.getPlace(args);
  }

  static visitReadyAction() {
    return {
      name: "check_visit_ready",
      description: "Check one place against this dog, using only what the published record states: animal registration, size rule, hours and closed days. Returns verdict 'yes', 'check' or 'no', one line per rule, and the facts. Call it when the visitor asks whether their dog may enter a particular place. Report the verdict as the source's reading, never as a permission.",
      effect: "read",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["id"],
        properties: {
          id: { type: "string", description: "Place id." },
          size: { type: "string", enum: ["small", "large"], description: "The dog's size. Omit to use the page's setting." },
          registered: { type: "boolean", description: "Whether the dog is registered for animal registration (동물등록). Omit when the visitor has not said." },
        },
      },
      execute: SiteActions.visitReady,
    };
  }

  static visitReady(args) {
    return App.page.checkVisitReady(args);
  }

  static addAction() {
    return {
      name: "add_to_walk_list",
      description: "Add one place to the visitor's walk list on this page. Call it only when the visitor asks to save a place. Reversible: the page and website_remove_from_walk_list can take it off again. Returns the updated list and version.",
      effect: "write",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["id"],
        properties: { id: { type: "string", description: "Place id from a search result." } },
      },
      execute: SiteActions.add,
    };
  }

  static add(args) {
    return App.page.addToWalkList(args);
  }

  static removeAction() {
    return {
      name: "remove_from_walk_list",
      description: "Take one place off the visitor's walk list. Call it only when the visitor asks.",
      effect: "write",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["id"],
        properties: { id: { type: "string", description: "Place id on the walk list." } },
      },
      execute: SiteActions.remove,
    };
  }

  static remove(args) {
    return App.page.removeFromWalkList(args);
  }

  static noteAction() {
    return {
      name: "log_visit_note",
      description: "Save a short note the visitor wants to keep about a place, such as 'the water fountain is off in winter'. Call it only when the visitor asks to remember something. It stays in their browser: there is no server, no account, and nobody else sees it.",
      effect: "write",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["id", "note"],
        properties: {
          id: { type: "string", description: "Place id the note is about." },
          note: { type: "string", minLength: 3, maxLength: 300, description: "The note, in the visitor's words." },
        },
      },
      execute: SiteActions.note,
    };
  }

  static note(args) {
    return App.page.logVisitNote(args);
  }
}

export const registerActions = SiteActions.registerActions;
