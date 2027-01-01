import "server-only";
import { createHash } from "node:crypto";
import { query, queryOne } from "./db";
import { chooseRealLinks, groundedSearcher, pageShows, parseAdvertDate, resolveRedirect } from "./global-jobs";

/**
 * Live hospital purchase requirements from outside the platform — tenders, RFPs, RFQs and bids from hospitals,
 * health departments, medical colleges and public health agencies — found with Google Search grounding.
 * Same rules as worldwide jobs: only results Gemini ties to a real search result are kept (nothing invented),
 * links are checked, and results are cached for 6 hours.
 */

export type GlobalTender = {
  title: string;
  buyer: string | null; // hospital, health department, medical college or agency
  location: string | null;
  value: string | null; // estimated value / budget as advertised
  quantity: string | null;
  published: string | null;
  deadline: string | null;
  reference: string | null; // tender / bid number
  description: string | null; // what is being bought: scope and specifications
  eligibility: string | null; // who can bid and how
  url: string; // tender notice / bid page
  listing?: boolean; // no single-notice link was found: url is a search for the notice
  sourceUrl: string | null;
  source: string;
};
export type TenderSearch = {
  tenders: GlobalTender[];
  searchWidget?: string | null;
  cached?: boolean;
  note?: string;
  diag?: Record<string, unknown>;
};
export type TenderParams = { category: string; custom?: string; country: string; state?: string; city?: string; keywords?: string; lane?: number };

export const WORLDWIDE = "Worldwide";
/** Each search fans out into 5 parallel lanes; "More results" runs the next 5 (15 kinds of source in all). */
export const TENDER_LANES_PER_PAGE = 5;
export const TENDER_MAX_PAGES = 3;
export const TENDER_MAX_LANE = TENDER_LANES_PER_PAGE * TENDER_MAX_PAGES;

/** What each vendor category means in procurement language, so the search finds the right notices. */
const CATEGORY_TERMS: Record<string, string> = {
  "Medical Equipment": "medical equipment: patient monitors, ventilators, defibrillators, infusion pumps, ICU / OT equipment",
  "Diagnostic & Imaging": "diagnostic and imaging equipment: X-ray, CT, MRI, ultrasound, mammography, ECG, C-arm",
  "Surgical Instruments": "surgical instruments, OT instrument sets, laparoscopy and endoscopy instruments",
  "Medical Consumables": "medical consumables and disposables: syringes, gloves, catheters, dressings, sutures, PPE",
  Pharmaceuticals: "drugs, medicines, pharmaceuticals and vaccines supply (rate contracts)",
  "Laboratory Equipment": "laboratory equipment and reagents: analysers, haematology / biochemistry analysers, lab kits",
  "Hospital Furniture": "hospital furniture: hospital beds, ICU beds, stretchers, trolleys, bedside lockers",
  "Hospital IT / HMS": "hospital management system (HMS / HIS), EMR / EHR, PACS / RIS, LIS and hospital IT",
  Telemedicine: "telemedicine / teleconsultation platform, tele-radiology, remote patient monitoring",
  "Biomedical Services": "biomedical equipment maintenance, CMC / AMC of medical equipment, calibration",
  "Hospital Linen & Uniforms": "hospital linen, patient gowns, scrubs and staff uniforms",
  "Housekeeping & Sanitation": "hospital housekeeping, sanitation, biomedical waste management and pest control services",
  "Medical Gases": "medical gas pipeline system, oxygen plant (PSA), oxygen cylinders and liquid medical oxygen",
  "Facility & Infrastructure": "hospital construction, modular OT, renovation, HVAC, electrical and civil works",
  Other: "goods and services for hospitals and healthcare facilities",
};

/** Each country's procurement portals. */
const COUNTRY_PORTALS: Record<string, { national: string; local: string; aggregators: string }> = {
  India: { national: "GeM (gem.gov.in, bidplus), CPPP eprocure.gov.in", local: "state e-procurement portals (e.g. Maharashtra mahatenders, Karnataka KPPP, Tamil Nadu tntenders, UP etender.up.nic.in), state medical services corporations (TNMSC, KMSCL, BMSICL, RMSCL, MPPHSCL, HMSCL), AIIMS, ESIC, NHM, HLL Lifecare, district hospitals and government medical colleges", aggregators: "TenderTiger, BidAssist, TendersOnTime, Tender247, TendersInfo" },
  "United States": { national: "SAM.gov, state procurement portals", local: "public hospital systems, county health departments, VA medical centers, state university health systems", aggregators: "BidNet Direct, DemandStar, Bonfire, OpenGov Procurement, Periscope / BidSync, RFP Mart" },
  "United Kingdom": { national: "Find a Tender, Contracts Finder", local: "NHS Supply Chain, NHS trusts and ICBs, NHS Shared Business Services, Public Contracts Scotland (NHS Scotland), Sell2Wales (NHS Wales), eTendersNI", aggregators: "Tussell, Stotles, BiP Delta, In-Tend, Atamis" },
  Ireland: { national: "eTenders (etenders.gov.ie), TED", local: "HSE procurement, voluntary hospitals", aggregators: "Tenders Direct, TendersInfo" },
  Canada: { national: "CanadaBuys", local: "MERX, Bids&Tenders, provincial health authorities (Alberta Health Services, BC health authorities, Ontario hospitals, HealthPRO, Mohawk Medbuy)", aggregators: "Biddingo, Bids&Tenders" },
  Australia: { national: "AusTender", local: "HealthShare NSW / buy.nsw, HealthPurchasing Victoria, QTenders (Queensland Health), Tenders WA, SA Tenders, local health districts", aggregators: "TenderSearch, Australian Tenders, Tenders.net" },
  "New Zealand": { national: "GETS (gets.govt.nz)", local: "Health New Zealand | Te Whatu Ora, Pharmac", aggregators: "TenderLink" },
  "United Arab Emirates": { national: "Dubai eSupply, Abu Dhabi Government Procurement Gateway (ADGPG)", local: "DHA, SEHA / PureHealth, Emirates Health Services, MOHAP", aggregators: "TendersInfo, Tenders On Time, GlobalTenders" },
  "Saudi Arabia": { national: "Etimad (tenders.etimad.sa)", local: "NUPCO, Ministry of Health, health clusters, university hospitals", aggregators: "TendersInfo, Tenders On Time, GlobalTenders" },
  Qatar: { national: "Monaqasat", local: "Hamad Medical Corporation, PHCC, Sidra Medicine", aggregators: "TendersInfo, Tenders On Time" },
  Oman: { national: "Tender Board / eTendering Oman", local: "Ministry of Health, Royal Hospital, Sultan Qaboos University Hospital", aggregators: "TendersInfo" },
  Kuwait: { national: "Central Agency for Public Tenders (CAPT)", local: "Ministry of Health", aggregators: "TendersInfo" },
  Singapore: { national: "GeBIZ", local: "ALPS (healthcare supply chain), SingHealth, NUHS, NHG", aggregators: "TendersInfo" },
  Malaysia: { national: "ePerolehan (eP)", local: "Ministry of Health (KKM), university hospitals", aggregators: "TendersInfo, Tenders On Time" },
  "South Africa": { national: "eTenders (etenders.gov.za)", local: "provincial health departments, academic hospitals, NHLS", aggregators: "Tender Bulletins, OnlineTenders, EasyTenders" },
  Kenya: { national: "PPIP (tenders.go.ke)", local: "KEMSA, Kenyatta National Hospital, county health departments", aggregators: "Tenders.go.ke, TendersInfo, KenyaTenders" },
  Nigeria: { national: "Nigeria Open Contracting Portal (NOCOPO), Bureau of Public Procurement", local: "Federal Ministry of Health, teaching hospitals, federal medical centres, state hospital management boards, NPHCDA", aggregators: "Nigerian Tenders, TendersInfo" },
  Germany: { national: "service.bund.de, TED", local: "state and municipal procurement platforms (Vergabemarktplätze), university hospitals (Uniklinika), municipal hospitals", aggregators: "DTVP, Vergabe24, TendersInfo" },
  France: { national: "BOAMP, PLACE, TED", local: "AP-HP, CHU / regional hospital groups (GHT), UniHA, Resah", aggregators: "Marchés Online, France Marchés" },
};
const GENERIC_PORTALS = { national: "the national e-procurement / tender portal", local: "regional and municipal procurement portals, health ministries and departments, public hospitals, medical colleges", aggregators: "TendersInfo, Tenders On Time, GlobalTenders, Tender Impulse" };

type TenderLane = { where: string; focus: string; words: "main" | "alt" };
const REGION_LANES: TenderLane[] = [
  { where: "in India", focus: `Look on ${COUNTRY_PORTALS.India.national}, ${COUNTRY_PORTALS.India.local}.`, words: "main" },
  { where: "in the Middle East and Africa (UAE, Saudi Arabia, Qatar, Oman, Kuwait, Kenya, Nigeria, South Africa, Egypt)", focus: "Look on Etimad, NUPCO, Dubai eSupply, ADGPG, Monaqasat, Kenya PPIP / KEMSA, South Africa eTenders, Nigeria NOCOPO, ministries of health and teaching hospitals.", words: "main" },
  { where: "in the United Kingdom, Ireland and Europe", focus: "Look on Find a Tender, Contracts Finder, NHS Supply Chain, eTenders Ireland / HSE, TED (EU), BOAMP, service.bund.de, and hospitals' procurement pages.", words: "main" },
  { where: "in the United States and Canada", focus: "Look on SAM.gov, VA, public hospital systems' and county health departments' bids pages, BidNet, DemandStar, Bonfire, OpenGov, CanadaBuys, MERX and provincial health authorities.", words: "main" },
  { where: "in Australia, New Zealand and Asia (Singapore, Malaysia, Philippines, Indonesia, Vietnam, Bangladesh, Sri Lanka, Nepal)", focus: "Look on AusTender, HealthShare NSW, state tender sites, GETS, GeBIZ / ALPS, ePerolehan, PhilGEPS and national health ministries.", words: "main" },
  { where: "in India", focus: `Look on tender aggregators (${COUNTRY_PORTALS.India.aggregators}) and state medical services corporations' tender pages.`, words: "alt" },
  { where: "in the Middle East and Africa", focus: "Look on tender aggregators (TendersInfo, Tenders On Time, GlobalTenders) and hospital groups' procurement pages.", words: "alt" },
  { where: "in the United Kingdom, Ireland and Europe", focus: "Look on aggregators and frameworks (Tussell, Stotles, In-Tend, Atamis, NHS SBS, UniHA, Resah) and NHS trusts' procurement notices.", words: "alt" },
  { where: "in the United States and Canada", focus: "Look on RFP aggregators (RFP Mart, Periscope, Public Purchase, GovSpend, Biddingo) and university health systems' bid pages.", words: "alt" },
  { where: "anywhere in the world", focus: "Look on donor-funded health procurement: World Bank, UNICEF Supply Division, UNDP, WHO, Global Fund, Gavi, Asian Development Bank, African Development Bank and USAID health projects (UNGM, dgMarket, devex).", words: "main" },
  { where: "anywhere in the world", focus: "Look for notices published in the last 14 days on any government or health procurement site.", words: "alt" },
  { where: "anywhere in the world", focus: "Look on medical colleges', university hospitals' and research institutes' procurement / tenders pages worldwide.", words: "main" },
  { where: "anywhere in the world", focus: "Look on private hospital groups' RFQs / supplier calls (Apollo, Fortis, Manipal, Max, Aster, NMC, Mediclinic, IHH, Netcare) and group purchasing organisations.", words: "alt" },
  { where: "in Latin America (Brazil, Mexico, Colombia, Chile, Peru, Argentina)", focus: "Look on national procurement portals (Compras.gov.br, CompraNet, SECOP, ChileCompra) and health ministries / social security hospitals (IMSS, CCSS).", words: "main" },
  { where: "anywhere in the world", focus: "Look on global tender aggregators (TendersInfo, GlobalTenders, Tenders On Time, Tender Impulse, BidDetail) for hospital and health notices.", words: "main" },
];
function tenderLane(country: string, state: string, lane: number): TenderLane {
  if (country === WORLDWIDE) return REGION_LANES[(lane - 1) % REGION_LANES.length];
  const c = COUNTRY_PORTALS[country] ?? GENERIC_PORTALS;
  const where = `in ${state ? `${state}, ` : ""}${country}`;
  const lanes: TenderLane[] = [
    { where, focus: `Look on the national portals: ${c.national}.`, words: "main" },
    { where, focus: `Look on regional, state and local portals and health bodies: ${c.local}.`, words: "main" },
    { where, focus: "Look on hospitals', health departments' and medical colleges' own tender, purchasing, RFP and bid pages.", words: "main" },
    { where, focus: `Look on tender aggregators: ${c.aggregators}.`, words: "main" },
    { where, focus: "Look for notices published in the last 30 days on any government or health procurement site.", words: "alt" },
    { where, focus: `Look on the national portals again with other wording: ${c.national}.`, words: "alt" },
    { where, focus: `Look on regional and local portals with other wording: ${c.local}.`, words: "alt" },
    { where, focus: "Look on medical colleges', teaching hospitals' and research institutes' procurement pages.", words: "alt" },
    { where, focus: "Look on donor-funded health projects (World Bank, UNICEF, WHO, Global Fund, ADB, AfDB, EU) and NGO / foundation RFPs for health facilities.", words: "main" },
    { where, focus: `Look on tender aggregators with other wording: ${c.aggregators}.`, words: "alt" },
    { where, focus: "Look on private hospital groups', trust hospitals' and diagnostic chains' supplier calls, RFQs and EOIs.", words: "main" },
    { where, focus: "Look for annual maintenance contracts (AMC), rate contracts and framework agreements for hospitals and health departments (including CMC / AMC of equipment).", words: "alt" },
    { where, focus: "Look for notices published in the last 7 days.", words: "main" },
    { where, focus: "Look on municipal / city corporations' and district administrations' health department and district hospital tenders.", words: "alt" },
    { where, focus: "Look on any other site that lists open hospital / health tenders here, including newspapers' tender notices.", words: "main" },
  ];
  return lanes[(lane - 1) % lanes.length];
}
const ALT_WORDS = "supply of, procurement of, purchase of, rate contract for, AMC for, request for proposal, request for quotation, expression of interest, invitation to bid, framework agreement";

const TTL_HOURS = 6;
let cacheReady: Promise<unknown> | null = null;
const ensureCache = () =>
  (cacheReady ??= query(`CREATE TABLE IF NOT EXISTS ext_job_cache (key TEXT PRIMARY KEY, data JSONB NOT NULL, fetched_at TIMESTAMPTZ NOT NULL DEFAULT now())`).catch((e) => {
    cacheReady = null;
    throw e;
  }));
const clean = (s: unknown) => (typeof s === "string" ? s.replace(/<[^>]+>/g, "").replace(/\*\*/g, "").replace(/\s+/g, " ").trim() : "");
const noLinks = (v: string) => v.replace(/\s*\|?\s*https?:\/\/\S+/g, "").replace(/[\s|]+$/, "").trim();
const dash = (v: string | undefined) => (v && !/^(-|–|n\/?a|not (stated|specified|listed|given|disclosed|available)|unknown|none)$/i.test(v) ? v : null);
const host = (u: string) => { try { return new URL(u).hostname.replace(/^www\./, "").toLowerCase(); } catch { return ""; } };
const GROUNDING = /^https:\/\/vertexaisearch\.cloud\.google\.com\/grounding-api-redirect\//;

export async function searchGlobalTenders(p: TenderParams): Promise<TenderSearch> {
  const params = {
    category: p.category,
    // "Other": the vendor types their own category (e.g. "solar panels", "sports equipment").
    custom: p.category === "Other" ? (p.custom ?? "").replace(/\s+/g, " ").trim().slice(0, 80) : "",
    country: p.country.trim(),
    state: p.country === WORLDWIDE ? "" : (p.state ?? "").trim().slice(0, 60),
    city: p.country === WORLDWIDE ? "" : (p.city ?? "").trim().slice(0, 60),
    keywords: (p.keywords ?? "").trim().slice(0, 80),
    lane: Math.min(Math.max(p.lane ?? 1, 1), TENDER_MAX_LANE),
  };
  const key = createHash("sha256").update(JSON.stringify({ kind: "tenders", v: 9, ...params }).toLowerCase()).digest("hex");
  await ensureCache();
  const cached = await queryOne<{ data: TenderSearch }>(
    `SELECT data FROM ext_job_cache WHERE key=$1 AND fetched_at > now() - ($2 || ' hours')::interval`,
    [key, String(TTL_HOURS)],
  );
  if (cached) return { ...cached.data, cached: true };

  const result = await fromWeb(params);
  if (result.tenders.length) {
    await query(
      `INSERT INTO ext_job_cache (key, data, fetched_at) VALUES ($1,$2,now())
       ON CONFLICT (key) DO UPDATE SET data=EXCLUDED.data, fetched_at=now()`,
      [key, JSON.stringify({ ...result, diag: undefined })],
    );
  }
  return result;
}

type Draft = { fields: string[]; desc: string; elig: string; lines: string[] };

async function fromWeb(p: Required<TenderParams>): Promise<TenderSearch> {
  const worldwide = p.country === WORLDWIDE;
  const L = tenderLane(p.country, p.state, p.lane);
  const where = p.city ? `in or near ${p.city}, ${L.where.replace(/^in /, "")}` : L.where;
  const max = 12;
  const hint = L.focus;
  const label = p.custom || p.category;
  const what = [p.keywords, p.custom ? `${p.custom} for hospitals, clinics or health facilities` : CATEGORY_TERMS[p.category] ?? p.category].filter(Boolean).join(" — ");
  const prompt = `Search Google for as many open tenders, RFPs, RFQs, EOIs or bids as you can from hospitals, clinics, health departments, medical colleges or public health agencies ${where} for: ${what}.
Run several different searches${L.words === "alt" ? ` using procurement wording (${ALT_WORDS})` : ""}, for example "${p.keywords || label} tender hospital", "${p.keywords || label} RFP health department", "${p.keywords || label} bid medical college", "supply of ${p.keywords || label} for hospitals tender", and keep going until you have at least 8 notices or have truly run out.
Today's date: ${new Date().toISOString().slice(0, 10)}. Prefer notices published in the last 60 days whose bid deadline is after today.
${hint}
Rules:
- Only report notices from web pages your searches actually returned. Never invent a notice, value, quantity, date or link; if a detail isn't on the page, write -.
- Skip notices whose deadline has already passed.
- The link must be the address of that one notice as shown in your search results (not a search-results or listing page).
List up to ${max} notices. For each notice output exactly these three lines and nothing else:
TENDER: <title of what is being bought> | <buyer's actual name, e.g. AIIMS New Delhi or Leeds Teaching Hospitals NHS Trust> | <city, country> | <estimated value or budget with currency, or -> | <quantity, or -> | <published date, or -> | <bid deadline, or -> | <tender / reference number, or -> | <link>
DESC: <2-3 sentences: exactly what is required — items, specifications, scope of work, delivery or contract period>
ELIG: <who can bid and how: eligibility, EMD / bid security, documents, submission method, or ->
Only if your searches found nothing at all, output exactly: NONE`;

  const deadline = Date.now() + 110_000;
  const searcher = groundedSearcher(deadline, "worldwide-tenders");
  const ask = searcher.ask;
  let res = await ask(prompt);
  let attempts = 1;
  const searched = (r: typeof res) => Boolean(r.candidates?.[0]?.groundingMetadata?.groundingChunks?.length) || /vertexaisearch\.cloud\.google\.com\/grounding-api-redirect/.test(r.text ?? "");
  if (!searched(res) && deadline - Date.now() > 12_000) {
    attempts++;
    res = await ask(`You MUST run Google Search now (several searches if needed) and only report notices from the pages it returns. Do not answer from memory.\n\n${prompt}`);
  }

  const md = res.candidates?.[0]?.groundingMetadata;
  const chunks = md?.groundingChunks ?? [];
  const supports = md?.groundingSupports ?? [];

  const drafts: Draft[] = [];
  for (const raw of (res.text ?? "").split("\n")) {
    const l = raw.trim().replace(/^[-*\d.)\s]+(?=\**(TENDER|DESC|ELIG):)/i, "");
    const m = l.match(/^\**(TENDER|DESC|ELIG):\**\s*(.*)$/i);
    if (!m) continue;
    const kind = m[1].toUpperCase();
    if (kind === "TENDER") drafts.push({ fields: m[2].split("|").map(clean), desc: "", elig: "", lines: [l] });
    else if (drafts.length) {
      const d = drafts[drafts.length - 1];
      d.lines.push(l);
      if (kind === "DESC") d.desc = noLinks(clean(m[2]));
      else d.elig = noLinks(clean(m[2]));
    }
  }

  const backing = (d: Draft) => {
    const idx = supports
      .filter((s) => {
        const t = (s.segment?.text ?? "").trim();
        return t.length > 8 && d.lines.some((line) => line.includes(t) || t.includes(line.slice(0, 50)));
      })
      .flatMap((s) => s.groundingChunkIndices ?? []);
    return [...new Set(idx)].map((i) => chunks[i]?.web).filter((w): w is NonNullable<typeof w> => Boolean(w?.uri));
  };
  const urlIn = (d: Draft) => (d.fields.slice(8).join("|").match(/https?:\/\/[^\s|)>\]]+/) ?? [])[0];
  const today = new Date().toISOString().slice(0, 10);
  const isoDate = (v: string | undefined) => parseAdvertDate(v, p.country);
  const dropped: Record<string, number> = {};
  const drop = (why: string) => { dropped[why] = (dropped[why] ?? 0) + 1; return false; };
  const seen = new Set<string>();

  const prelim = drafts
    .filter((d) => {
      if (!d.fields[0]) return drop("no title");
      const closes = isoDate(d.fields[6]);
      if (closes && closes < today) return drop("deadline passed");
      const pub = isoDate(d.fields[5]);
      if (!closes && (!pub || pub < new Date(Date.now() - 45 * 86_400_000).toISOString().slice(0, 10))) return drop("no deadline and not recent");
      const k = `${d.fields[0]}|${d.fields[1] ?? ""}`.toLowerCase();
      if (seen.has(k)) return drop("duplicate");
      seen.add(k);
      return true;
    })
    .slice(0, max)
    .map((d) => {
      const typed = urlIn(d);
      const lineGrounding = d.lines.join(" ").match(/https:\/\/vertexaisearch\.cloud\.google\.com\/grounding-api-redirect\/[^\s|)>\]]+/g) ?? [];
      const supported = backing(d).map((w) => w.uri!).filter(Boolean);
      const h = typed && !GROUNDING.test(typed) ? host(typed) : "";
      const sameSite = h
        ? chunks.map((c) => c.web).filter((w): w is NonNullable<typeof w> => {
            const dm = (w?.domain || w?.title || "").replace(/^www\./, "").toLowerCase();
            return Boolean(w?.uri && dm && (h === dm || h.endsWith(`.${dm}`)));
          }).map((w) => w.uri!)
        : [];
      return { d, typed: typed && !GROUNDING.test(typed) ? typed : undefined, lineGrounding, supported, sameSite };
    });

  const resolved = new Map<string, string>();
  await Promise.all(
    [...new Set(prelim.flatMap((x) => [...x.lineGrounding, ...x.supported.slice(0, 3), ...x.sameSite.slice(0, 3)]))].map(async (u) => resolved.set(u, await resolveRedirect(u))),
  );
  const r = (u: string) => resolved.get(u) ?? u;

  const picked = await Promise.all(
    prelim.map(async (x) => {
      const links = await chooseRealLinks({
        lineResults: x.lineGrounding.map(r),
        supportResults: x.supported.slice(0, 3).map(r),
        siteResults: x.sameSite.slice(0, 3).map(r),
        typed: x.typed,
        title: x.d.fields[0],
        reference: dash(x.d.fields[7]) ?? undefined,
        owner: x.d.fields[1],
        place: x.d.fields[2],
      });
      return { ...x, links };
    }),
  );

  // One page can't be the notice for two different tenders: keep it only for the tender(s) it really shows.
  const uses = new Map<string, number>();
  for (const x of picked) if (x.links) uses.set(x.links.url, (uses.get(x.links.url) ?? 0) + 1);
  await Promise.all(
    picked.map(async (x) => {
      if (!x.links || (uses.get(x.links.url) ?? 0) < 2) return;
      if (await pageShows(x.links.url, dash(x.d.fields[7]) ?? undefined, x.d.fields[0])) return;
      const alt = x.links.alt && (uses.get(x.links.alt) ?? 0) < 1 ? x.links.alt : null;
      x.links = alt ? { url: alt, alt: null, listing: false } : null;
    }),
  );

  const tenders: GlobalTender[] = picked
    .filter((x) => x.links || drop("no real link found"))
    .map(({ d, links }) => {
      const [title, buyer, location, value, quantity, published, closing, reference] = d.fields;
      return {
        title,
        buyer: /^(hospital|clinic|college|ministry|district|department|health department|medical college)$/i.test(buyer ?? "") ? null : dash(buyer?.replace(/_\d+$/, "")),
        location: dash(location) ?? (worldwide ? null : p.country),
        value: dash(value),
        quantity: dash(quantity),
        published: (() => { const iso = isoDate(published); return iso && iso > today ? null : dash(published); })(),
        deadline: dash(closing),
        reference: dash(reference),
        description: dash(d.desc),
        eligibility: dash(d.elig),
        url: links!.url,
        listing: links!.listing || undefined,
        sourceUrl: links!.alt,
        source: host(links!.url),
      };
    });

  const diag = {
    query: `${what} | ${where} | lane ${p.lane}`, model: searcher.model(), attempts,
    drafts: drafts.length, kept: tenders.length, dropped, chunks: chunks.length, supports: supports.length,
    reply: (res.text ?? "").slice(0, 2500),
  };
  console.log("[worldwide-tenders]", JSON.stringify({ ...diag, reply: tenders.length ? undefined : diag.reply.slice(0, 800) }));
  return {
    tenders,
    searchWidget: md?.searchEntryPoint?.renderedContent ?? null,
    note: tenders.length ? undefined : "No open hospital tenders found on the web for this search right now. Try another category, a broader keyword or Worldwide.",
    diag,
  };
}
