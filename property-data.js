"use strict";

const kawasakiRegion = "川崎市川崎区";

async function fetchPropertyFile(path) {
 const response = await fetch(path, {cache: "no-store"});
 if (!response.ok) throw new Error(path + ": " + response.status);
 const data = await response.json();
 if (!Array.isArray(data.properties)) throw new Error(path + ": invalid properties");
 return data;
}

async function loadPropertyData() {
 const [daily, manual] = await Promise.all([
  fetchPropertyFile("./properties.json"),
  fetchPropertyFile("./manual-properties.json").catch(() => null)
 ]);
 const byId = new Map(daily.properties.map(property => [
  property.id, {region: kawasakiRegion, kind: "used", ...property, collected: true}
 ]));

 for (const candidate of manual?.properties ?? []) {
  const existing = byId.get(candidate.propertyId);
  if (!existing || !existing.collected) {
   if (!byId.has(candidate.id)) byId.set(candidate.id, {...candidate, candidate: true});
   continue;
  }

  const sources = new Map(existing.sources.map(source => [source.url, source]));
  for (const source of candidate.sources) {
   if (!sources.has(source.url)) sources.set(source.url, source);
  }

  const history = new Map(candidate.history.map(row => [row.date, row]));
  for (const row of existing.history) {
   const manualObservation = history.get(row.date);
   if (Number.isFinite(row.price) || !Number.isFinite(manualObservation?.price) ||
       row.state === "掲載終了" || row.state === "条件外") history.set(row.date, row);
  }

  byId.set(existing.id, {
   ...existing,
   candidate: true,
   checked: [candidate.checked, existing.sourceUpdated].filter(Boolean).sort().at(-1) ?? null,
   sources: [...sources.values()],
   history: [...history.values()].sort((a, b) => a.date.localeCompare(b.date)),
   note: [existing.note, candidate.note].filter(Boolean).join(" ")
  });
 }

 return {...daily, properties: [...byId.values()], candidatesUnavailable: manual === null};
}
