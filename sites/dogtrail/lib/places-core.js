// Mungmap's data and rules, with no page and no DOM: used by the page (script.js), by the
// assistant's actions (site-actions.js) and by the action bridge that other agent sites
// load in a hidden frame (bridge/bridge-actions.js). One copy of the rules, three callers.
//
// The rule of this file: a fact the published record does not state is "unknown", never
// "allowed". Nothing here invents hours, fees or permissions.

/** Read the place list. */
export async function loadPlaces(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`places.json answered ${response.status}`);
  const data = await response.json();
  const places = Array.isArray(data.places) ? data.places : [];
  return { places, source: data.source || null };
}

/** The short shape the assistant works with: enough to choose, not the long notes. */
export function brief(place) {
  return {
    id: place.id,
    name: place.name,
    kind: place.kind,
    area: place.area,
    zone: place.zone,
    hours: place.hours || null,
    fee: place.feeHuman || place.feeDog || (place.free ? "free" : null),
    entry: place.reg || null,
    sizeRule: place.split || null,
  };
}

/**
 * Filter the list. Every filter is optional; an empty one means "everything".
 *
 * :param places: The place records.
 * :param filters: {query, zone, kind, size, freeOnly}. Region and kind must match the
 *   list's own values exactly.
 * :return: {total, places}
 */
export function query(places, filters = {}) {
  const q = String(filters.query ?? "").trim().toLowerCase();
  const zone = filters.zone ?? "";
  const kind = filters.kind ?? "";
  const size = filters.size ?? "";
  const freeOnly = filters.freeOnly === true;
  const haystack = (place) => `${place.name} ${place.area || ""} ${place.addr || ""} ${place.note || ""} ${place.owner || ""}`.toLowerCase();
  const matched = places.filter((place) => {
    if (zone && place.zone !== zone) return false;
    if (kind && place.kind !== kind) return false;
    if (freeOnly && place.free !== true) return false;
    if (size === "large" && /소형견\s*전용/.test(place.split || "")) return false;
    if (size === "small" && /대형견\s*전용/.test(place.split || "")) return false;
    if (q && !haystack(place).includes(q)) return false;
    return true;
  });
  return { total: matched.length, places: matched };
}

/**
 * Decide whether a dog may go in, using only what the record states.
 *
 * :param place: One place record.
 * :param dog: {size: "small"|"large"|null, registered: true|false|null}
 * :return: {verdict: "yes"|"check"|"no", answer, checks[], facts, caveat}
 */
export function visitReady(place, dog = {}) {
  const size = ["small", "large"].includes(dog.size) ? dog.size : null;
  const registered = typeof dog.registered === "boolean" ? dog.registered : null;
  const checks = [];

  const reg = place.reg || "";
  if (/필수|완료견만/.test(reg)) {
    if (registered === true) {
      checks.push({ rule: "Animal registration", status: "pass", detail: `The source requires it: ${reg}` });
    } else if (registered === false) {
      checks.push({ rule: "Animal registration", status: "fail", detail: `The source requires a registered dog: ${reg}` });
    } else {
      checks.push({ rule: "Animal registration", status: "unknown", detail: `Registration is required (${reg}); the visitor has not said whether the dog is registered.` });
    }
  } else if (reg) {
    checks.push({ rule: "Animal registration", status: "unknown", detail: `The source says: ${reg}` });
  } else {
    checks.push({ rule: "Animal registration", status: "unknown", detail: "The source does not state a registration rule for this place." });
  }

  const split = place.split || "";
  if (!size) {
    checks.push({ rule: "Dog size", status: "unknown", detail: "The visitor has not said how big the dog is." });
  } else if (/소형견\s*전용/.test(split) && size === "large") {
    checks.push({ rule: "Dog size", status: "fail", detail: `This area is for small dogs only: ${split}` });
  } else if (/대형견\s*전용/.test(split) && size === "small") {
    checks.push({ rule: "Dog size", status: "fail", detail: `This area is for large dogs only: ${split}` });
  } else if (split) {
    checks.push({ rule: "Dog size", status: "pass", detail: `The source states the size rule: ${split}` });
  } else {
    checks.push({ rule: "Dog size", status: "unknown", detail: "The source states no size rule for this place." });
  }

  const hours = place.hours || "";
  if (/24시간|상시/.test(hours)) {
    checks.push({ rule: "Opening hours", status: "pass", detail: `Open around the clock: ${hours}` });
  } else if (hours) {
    checks.push({ rule: "Opening hours", status: "unknown", detail: `Stated hours: ${hours}. This page does not compute whether that is open now.` });
  } else {
    checks.push({ rule: "Opening hours", status: "unknown", detail: "The source holds no opening hours for this place." });
  }

  if (place.closed) {
    checks.push({ rule: "Closed days", status: "unknown", detail: `The source says: ${place.closed}. Check today against it.` });
  }

  const failed = checks.some((check) => check.status === "fail");
  const unknown = checks.some((check) => check.status === "unknown");
  const verdict = failed ? "no" : unknown ? "check" : "yes";
  return {
    verdict,
    answer: {
      yes: "Yes, on the rules this source states.",
      check: "Probably — but the source leaves something open.",
      no: "Not on the rules this source states.",
    }[verdict],
    checks,
    facts: {
      address: place.addr,
      phone: place.tel || null,
      fee: place.feeHuman || place.feeDog || (place.free ? "free" : null),
      hours,
      closed: place.closed || null,
      officialPage: place.officialUrl || null,
      note: place.note || null,
    },
    caveat: "This is a reading of the published record, not a booking or a permission. Hours and rules change; call before a long drive.",
  };
}

/** The value the runtime uses to show a place's own facts in one line. */
export function oneLine(place) {
  return [place.name, place.area, place.hours, place.free ? "free" : place.feeDog || place.feeHuman]
    .filter(Boolean)
    .join(" · ");
}
