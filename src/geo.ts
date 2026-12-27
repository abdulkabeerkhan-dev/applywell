// Works out which countries a remote job accepts, from the text of its location.
const GROUPS: Record<string, string> = {
  africa: "DZ AO BJ BW BF BI CM CV CF TD KM CG CD CI DJ EG GQ ER SZ ET GA GM GH GN GW KE LS LR LY MG MW ML MR MU MA MZ NA NE NG RW ST SN SC SL SO ZA SS SD TZ TG TN UG ZM ZW",
  asia: "AF AM AZ BH BD BT BN KH CN GE HK IN ID IR IQ IL JP JO KZ KW KG LA LB MO MY MV MN MM NP OM PK PS PH QA SA SG KR LK SY TW TJ TH TL TR TM AE UZ VN YE",
  europe: "AL AD AT BY BE BA BG HR CY CZ DK EE FI FR DE GR HU IS IE IT XK LV LI LT LU MT MD MC ME NL MK NO PL PT RO RU SM RS SK SI ES SE CH TR UA GB",
  eu: "AT BE BG HR CY CZ DK EE FI FR DE GR HU IE IT LV LT LU MT NL PL PT RO SK SI ES SE",
  northamerica: "US CA MX",
  latam: "AR BO BR CL CO CR CU DO EC SV GT HN MX NI PA PY PE PR UY VE BZ GY SR JM TT HT",
  oceania: "AU NZ FJ PG WS TO VU SB",
  mideast: "BH EG IR IQ IL JO KW LB OM PS QA SA SY TR AE YE",
  gcc: "BH KW OM QA SA AE",
  nordics: "DK FI IS NO SE",
  dach: "DE AT CH",
  southasia: "AF BD BT IN MV NP PK LK",
  seasia: "BN KH ID LA MY MM PH SG TH TL VN",
};
const set = (...keys: string[]) => new Set(keys.flatMap((k) => GROUPS[k].split(" ")));
const REGIONS: Record<string, Set<string>> = {
  africa: set("africa"), asia: set("asia"), europe: set("europe"), eu: set("eu"),
  northamerica: set("northamerica"), latam: set("latam"), oceania: set("oceania"),
  americas: set("northamerica", "latam"), emea: set("europe", "mideast", "africa"),
  apac: set("asia", "oceania"), mideast: set("mideast"), mena: set("mideast"), mea: set("mideast", "africa"), gcc: set("gcc"),
  nordics: set("nordics"), dach: set("dach"), southasia: set("southasia"), seasia: set("seasia"),
};
for (const c of "DZ EG LY MA TN".split(" ")) REGIONS.mena.add(c);

export const COUNTRY_CODES = [...new Set(Object.values(GROUPS).join(" ").split(" "))];
const names = new Intl.DisplayNames(["en"], { type: "region" });
export const countryName = (code: string) => (code === "XK" ? "Kosovo" : names.of(code) ?? code);

const ALIASES: [RegExp, string][] = [
  [/\b(?:US|USA|U\.S\.A?\.?|United States(?: of America)?|US-only)(?![A-Za-z])/g, "US"],
  [/\b(?:UK|U\.K\.|United Kingdom|Great Britain|England|Scotland|Wales|Northern Ireland)(?![A-Za-z])/g, "GB"],
  [/\b(?:UAE|U\.A\.E\.|United Arab Emirates|Dubai|Abu Dhabi)\b/g, "AE"],
  [/\b(?:KSA|Riyadh|Jeddah)\b/g, "SA"], [/\bIND\b/g, "IN"], [/\bMEX\b/g, "MX"], [/\bPAK\b/g, "PK"], [/\bPHL\b/g, "PH"], [/\bBRA\b/g, "BR"], [/\bT[üu]rkiye/gi, "TR"], [/\bViet Nam\b/gi, "VN"],
  [/\b(?:Memphis|Dallas|Houston|Philadelphia|Phoenix|San Diego|San Jose|Nashville|Charlotte|Minneapolis|Detroit|Salt Lake City|Las Vegas|Raleigh|Tampa|Orlando|Pittsburgh|Kansas City)\b/g, "US"],
  [/\b(?:Czech Republic|Czechia)\b/gi, "CZ"], [/\bTurkey\b/gi, "TR"], [/\bIvory Coast\b/gi, "CI"],
  [/\b(?:South Korea|Korea)\b/gi, "KR"], [/\bHong Kong\b/gi, "HK"], [/\bMyanmar\b/gi, "MM"], [/\bPalestine\b/gi, "PS"],
  [/\bBosnia\b/gi, "BA"], [/\bMacedonia\b/gi, "MK"],
  // Places that postings name without the country.
  [/\b(?:San Francisco|New York|NYC|Boston|Seattle|Austin|Chicago|Denver|Los Angeles|Atlanta|Washington,? D\.?C\.?|Miami|Portland|Bay Area)\b/g, "US"],
  [/\b(?:Alabama|Alaska|Arizona|Arkansas|California|Colorado|Connecticut|Delaware|Florida|Hawaii|Idaho|Illinois|Indiana|Iowa|Kansas|Kentucky|Louisiana|Maine|New Mexico|Maryland|Massachusetts|Michigan|Minnesota|Mississippi|Missouri|Montana|Nebraska|Nevada|New Hampshire|New Jersey|North Carolina|North Dakota|Ohio|Oklahoma|Oregon|Pennsylvania|Rhode Island|South Carolina|South Dakota|Tennessee|Texas|Utah|Vermont|Virginia|Wisconsin|Wyoming)\b/g, "US"],
  [/,\s*(?:CA|NY|TX|WA|MA|CO|IL|FL|GA|NC|VA|OR|PA|NJ|AZ|UT|OH|MI|MN|DC)\b/g, "US"],
  [/\b(?:District of Columbia|West Coast|East Coast|Washington)\b/g, "US"], [/\bCalgary\b/g, "CA"], [/\bLondon\b/g, "GB"], [/\b(?:Toronto|Vancouver|Montreal|Ontario|British Columbia|Quebec|Alberta)\b/g, "CA"],
  [/\b(?:Berlin|Munich|Hamburg)\b/g, "DE"], [/\bParis\b/g, "FR"], [/\bAmsterdam\b/g, "NL"], [/\bDublin\b/g, "IE"],
  [/\b(?:Barcelona|Madrid)\b/g, "ES"], [/\bLisbon\b/g, "PT"], [/\bWarsaw\b/g, "PL"], [/\bStockholm\b/g, "SE"],
  [/\b(?:Bangalore|Bengaluru|Mumbai|Hyderabad|New Delhi|Delhi|Pune|Chennai|Gurgaon|Gurugram)\b/g, "IN"],
  [/\b(?:Sydney|Melbourne|Brisbane)\b/g, "AU"], [/\bTokyo\b/g, "JP"], [/\bTel Aviv\b/g, "IL"],
  [/\b(?:Lahore|Karachi|Islamabad)\b/g, "PK"], [/\b(?:São Paulo|Sao Paulo)\b/g, "BR"], [/\bManila\b/g, "PH"],
];
const REGION_WORDS: [RegExp, string][] = [
  [/\bEMEA\b/gi, "emea"], [/\b(?:APAC|Asia[- ]Pacific)\b/gi, "apac"], [/\b(?:LATAM|Latin America|South America|Central America)\b/gi, "latam"],
  [/\bNorth(?:ern)? America\b/gi, "northamerica"], [/\bNAMER\b/g, "northamerica"], [/\bAMER\b/g, "americas"], [/\bAmericas\b/gi, "americas"],
  [/\bEU\b/g, "eu"], [/\b(?:European Union|EEA)\b/gi, "eu"], [/\bEurope(?:an)?\b/gi, "europe"],
  [/\bSouth(?:ern)? Asia\b/gi, "southasia"], [/\bSouth[- ]?East Asia\b/gi, "seasia"], [/\bAsia\b/gi, "asia"],
  [/\bAfrica\b/gi, "africa"], [/\bMENA\b/g, "mena"], [/\bMEA\b/g, "mea"], [/\bMiddle East\b/gi, "mideast"], [/\bGCC\b/g, "gcc"],
  [/\bOceania\b/gi, "oceania"], [/\bNordics?\b/gi, "nordics"], [/\bDACH\b/g, "dach"],
];
const NAMES: [RegExp, string][] = COUNTRY_CODES
  .filter((c) => !["US", "GB", "AE", "CZ", "TR", "CI", "KR", "HK", "MM", "PS", "BA", "MK", "GE"].includes(c))
  .map((c) => [new RegExp(`\\b${countryName(c).replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/ & /g, " (?:&|and) ")}(?![A-Za-z])`, "gi"), c] as [RegExp, string])
  .sort((a, b) => b[0].source.length - a[0].source.length);

// "Remote - TX". A few state codes are also country codes, so those need another state beside them to be sure.
const STATES = new Set("AL AK AZ AR CA CO CT DC DE FL GA HI IA ID IL IN KS KY LA MA MD ME MI MN MO MS MT NC ND NE NH NJ NM NV NY OH OK OR PA RI SC SD TN TX UT VA VT WA WI WV WY".split(" "));
const EITHER = new Set("AR CA CO DE ID IL IN".split(" "));
const stateOf = (part: string) => { const m = part.match(/^\s*(?:remote|washington)\s*[-–,]\s*([A-Z]{2})(?:\s+metro)?\s*$/i); return m && STATES.has(m[1]) ? m[1] : ""; };

/** "*" = worldwide, "" = not stated, otherwise codes such as "US|CA|r:emea". */
export function readGeo(text: string): string {
  // Boards list several places as "Home based - EMEA; Office based - Taipei". Offices don't count when there is a remote option.
  const parts = text.split(";").map((p) => p.trim()).filter(Boolean);
  const states = parts.map(stateOf);
  if (parts.length && states.every(Boolean)) return states.length > 1 || !EITHER.has(states[0]) ? "US" : `US|${states[0]}`;
  if (/^\s*(?:remote\s*[-–,]\s*)?georgia\s*$/i.test(text)) return "US|GE";
  if (parts.length > 1) {
    const home = parts.filter((p) => !/^(office|on-?site|hybrid)/i.test(p)), all = (home.length ? home : parts).map(readGeo);
    return all.includes("*") ? "*" : [...new Set(all.flatMap((g) => g.split("|")).filter(Boolean))].join("|");
  }
  let rest = text;
  const found = new Set<string>();
  const take = (list: [RegExp, string][], prefix = "") => {
    for (const [re, code] of list) {
      const next = rest.replace(re, " ");
      if (next !== rest) { found.add(prefix + code); rest = next; }
    }
  };
  take(NAMES); take(ALIASES);
  // "South Africa" and "North America" are gone or matched before the shorter words.
  take(REGION_WORDS, "r:");
  if (found.size) return [...found].join("|");
  return /\b(worldwide|world[- ]wide|anywhere|global(?:ly)?|international|any country|any location|all locations)\b/i.test(text) ? "*" : "";
}

/** "Asia" on a job titled "(India, Remote)" means India, so a country in the title narrows a region it belongs to. */
export function placeOf(location: string, title: string): string {
  const geo = readGeo(location), named = readGeo(title).replace("*", "");
  if (!geo) return named;
  const parts = geo.split("|"), inside = named.split("|").filter((c) => c && !c.startsWith("r:") && parts.some((g) => REGIONS[g.slice(2)]?.has(c)));
  return parts.every((g) => g.startsWith("r:")) && inside.length ? inside.join("|") : geo;
}

export function openTo(geo: string, countries: string[]): "yes" | "no" | "unclear" {
  if (geo === "*") return "yes";
  if (!geo) return "unclear";
  return geo.split("|").some((g) => (g.startsWith("r:") ? countries.some((c) => REGIONS[g.slice(2)]?.has(c)) : countries.includes(g))) ? "yes" : "no";
}
