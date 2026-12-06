// Nightvet's clinic data and search, with no page and no DOM: used by the page
// (script.js), by the assistant's actions (site-actions.js) and by the action bridge that
// other agent sites load (bridge/bridge-actions.js).
//
// The records are licences and published 24-hour notices. Nothing here upgrades a lead
// into a promise: a clinic without the 24-hour flag is not "probably closed", and a
// flagged clinic is "registered as 24-hour", not "open now".

export async function loadVets(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`vets.json answered ${response.status}`);
  const data = await response.json();
  return { vets: Array.isArray(data.hospitals) ? data.hospitals : [], source: data.source || null, h24: data.h24 || 0 };
}

export function brief(vet) {
  return {
    id: vet.id,
    name: vet.name,
    area: [vet.sido, vet.sigungu].filter(Boolean).join(" "),
    address: vet.addr,
    phone: vet.tel || null,
    open24h: vet.h24 === 1,
  };
}

/**
 * Filter clinics.
 *
 * :param vets: The clinic records.
 * :param filters: {sido, district, word, only24}. `sido` must match exactly; `district`
 *   and `word` are substrings.
 * :return: {total, vets}
 */
export function query(vets, filters = {}) {
  const sido = filters.sido ?? "";
  const district = String(filters.district ?? "").trim().toLowerCase();
  const word = String(filters.word ?? "").trim().toLowerCase();
  const only24 = filters.only24 === true;
  const matched = vets.filter((vet) => {
    if (sido && vet.sido !== sido) return false;
    if (only24 && vet.h24 !== 1) return false;
    if (district) {
      const hay = `${vet.sigungu || ""} ${vet.addr || ""}`.toLowerCase();
      if (!hay.includes(district)) return false;
    }
    if (word && !String(vet.name || "").toLowerCase().includes(word)) return false;
    return true;
  });
  return { total: matched.length, vets: matched };
}

/** Order by how useful a lead is: 24-hour first, then by name. */
export function leads(list) {
  return [...list].sort((a, b) => (b.h24 === 1) - (a.h24 === 1) || String(a.name).localeCompare(String(b.name), "ko"));
}
