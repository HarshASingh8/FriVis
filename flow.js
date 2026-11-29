/* FriVis flow: stages, questions, branching, rules. Pure data and functions, no page code. */
var FLOW = (function () {
  var CTRY = typeof COUNTRIES !== 'undefined' ? COUNTRIES : require('./countries.js');
  var TAX = typeof TAXONOMY !== 'undefined' ? TAXONOMY : require('./taxonomy.js');
  var FAC = typeof FACTORS !== 'undefined' ? FACTORS : require('./factors.js');
  var CALCM = typeof CALC !== 'undefined' ? CALC : require('./calc.js');
  var FWM = typeof FRAMEWORKS !== 'undefined' ? FRAMEWORKS : require('./frameworks.js');
  var ECMM = typeof ECM !== 'undefined' ? ECM : require('./ecm.js');
  var EEIOM = typeof EEIO !== 'undefined' ? EEIO : require('./eeio.js');
  var MODM = typeof MODS !== 'undefined' ? MODS : require('./mods.js');
  var CHECKED = '26 Nov 2026';
  function has(v, x) { return Array.isArray(v) && v.indexOf(x) >= 0; }
  function anyOf(v, list) { return Array.isArray(v) && v.some(function (x) { return list.indexOf(x) >= 0; }); }

  var STAGES = [
    { id: 'about', name: 'About', intro: 'A few details about you and why you are here. Your answers decide which questions come next.' },
    { id: 'company', name: 'Company', intro: 'The basics of the company this report is for.' },
    { id: 'industry', name: 'Industry', intro: 'Pick the sector, then the closest industry. Each choice opens more specific questions.' },
    { id: 'ops', name: 'Sites', intro: 'How your sites run. The questions here depend on your industry.' },
    { id: 'goal', name: 'Report', intro: 'Choose the report you want. Each option shows whether it applies to you.' },
    { id: 'details', name: 'Details', intro: 'The report you picked needs a few more facts.' },
    { id: 'data', name: 'Data', intro: 'Your quantities for the year. If you do not have something, say so. FriVis will list what to collect and how close the report can get without it.' },
    { id: 'scope3', name: 'Scope 3', intro: 'Scope 3 is the emissions in your value chain. For each of the 15 categories, say what data you have. FriVis calculates only where it has a sourced method.', show: function (a) { return wants(a, 'scope3'); } },
    { id: 'extra', name: 'More data', intro: 'The extra parts you picked need their own figures. Every question here is optional. Skip what you do not have: the report will say that nothing was entered.', show: function (a) { return MODM.NEW_PARTS.some(function (p) { return wants(a, p); }); } },
    { id: 'evidence', name: 'Evidence', intro: 'The documents behind your numbers. Mark what you have. Uploading is optional.' },
    { id: 'plan', name: 'Rules', intro: 'FriVis checks which rules apply, then confirms the guideline for each part of your report.' },
    { id: 'report', name: 'Report', intro: '' }
  ];
  function visibleStages(a) { return STAGES.filter(function (s) { return !s.show || s.show(a); }); }

  /* ---------- option lists ("!" marks an option that clears the others) ---------- */
  var YN = ['Yes', 'No'], YNS = ['Yes', 'No', 'Not sure'];
  var FAC_TYPES = ['Manufacturing plant','Office','Warehouse','Data centre','Farm or field operation','Retail outlet','Hospital or clinic','Mine or quarry','Hotel or restaurant','School or campus','Other'];
  var HELD = ['Owned', 'Leased or rented'];
  var ENERGY = ['Grid electricity','Diesel generator','Natural gas','LPG','Coal','Biomass','Furnace oil','On-site solar','Purchased steam or heat'];
  var LEGAL = ['Private limited company','Public limited company','Limited liability partnership','Partnership firm','Sole proprietorship','Cooperative society','Subsidiary of a foreign company','Branch of a foreign company','Government body or public enterprise','Non-profit or trust','Other'];
  var SUBS = {}; TAX.SECTORS.forEach(function (s) { SUBS[s[0]] = s[2].map(function (x) { return x[0]; }); });
  var ACTS = TAX.ACTS;
  var BRSR_CORE = ['Greenhouse gas footprint','Water footprint','Energy footprint','Embracing circularity (waste)','Employee wellbeing and safety','Gender diversity','Inclusive development','Fairness to customers and suppliers','Openness of business'];
  var BASIS = ['Measured (meters or bills)', 'From purchase records', 'My own estimate'];
  var APPR_TEXT = {
    equity: 'Count each entity in proportion to the share you own. A 60% subsidiary counts 60%.',
    financial: 'Count 100% of entities you control financially and 0% of the rest. Control means you can direct its finances and operations to gain economic benefit.',
    operational: 'Count 100% of entities where you or a subsidiary run the day-to-day operating policies, and 0% of the rest. Often the simplest for industrial groups.'
  };

  /* ---------- sources ---------- */
  var SRC = {
    sebiCirc: { label: 'SEBI circular of 12 July 2023: BRSR Core, assurance and value chain (copy on NSE archives)', url: 'https://nsearchives.nseindia.com/web/sites/default/files/inline-files/SEBI_Circular_12072023.pdf', tier: 'Regulator' },
    sebi2025: { label: 'SEBI Whole-Time Member speaking notes, 3 July 2025', url: 'https://www.sebi.gov.in/sebi_data/attachdocs/jul-2025/1752724472552.pdf', tier: 'Regulator' },
    sebiAnnex: { label: 'SEBI, Annexure I: Format of BRSR Core', url: 'https://www.sebi.gov.in/sebi_data/commondocs/jul-2023/Annexure_I-Format-of-BRSR-Core_p.pdf', tier: 'Regulator' },
    brsrVc: { label: 'Commentary on the March 2025 SEBI change to value-chain and assessment wording', url: 'https://www.india-briefing.com/news/brsr-reporting-in-india-key-changes-to-esg-disclosures-introduced-by-sebi-36261.html/', tier: 'Commentary', low: true },
    ecCbam: { label: 'European Commission, Carbon Border Adjustment Mechanism', url: 'https://taxation-customs.ec.europa.eu/carbon-border-adjustment-mechanism_en', tier: 'EU institution' },
    ecCbamDef: { label: 'European Commission, CBAM definitive regime', url: 'https://taxation-customs.ec.europa.eu/carbon-border-adjustment-mechanism/cbam-definitive-regime_en', tier: 'EU institution' },
    ecAtm: { label: 'European Commission, Access2Markets: start of the CBAM definitive period', url: 'https://trade.ec.europa.eu/access-to-markets/en/news/start-definitive-period-cbam-eu', tier: 'EU institution' },
    pibCcts: { label: 'PIB, GHG intensity targets for 208 more industries, 22 Jan 2026', url: 'https://www.pib.gov.in/PressReleasePage.aspx?PRID=2217239', tier: 'Government of India' },
    icap: { label: 'ICAP, compliance obligations under India\'s CCTS', url: 'https://icapcarbonaction.com/en/node/1140', tier: 'Commentary', low: true },
    dteSteel: { label: 'Down To Earth, iron and steel CCTS draft targets', url: 'https://www.downtoearth.org.in/economy/indias-iron-and-steel-sector-moves-closer-to-ccts-compliance-will-larger-decarbonisation-follow', tier: 'Press', low: true },
    ecAct: { label: 'Energy Conservation Act, 2001, Chapter V (BEE copy)', url: 'https://beeindia.gov.in/sites/default/files/The%20Energy%20Conservation%20Act,%20chp5.pdf', tier: 'Legislation' },
    beeNotif: { label: 'BEE notification: designated consumers get an energy audit from an accredited energy auditor', url: 'https://beeindia.gov.in/sites/default/files/Notification%20MEA.pdf', tier: 'Regulator' },
    csrdOeil: { label: 'European Parliament Legislative Observatory, Omnibus I final act, 26 Feb 2026', url: 'https://oeil.europarl.europa.eu/oeil/en/procedure-document-summary/pdf?id=1890047', tier: 'EU institution' },
    csrdWC: { label: 'White & Case, EU sustainability rules after the Omnibus I package', url: 'https://www.whitecase.com/insight-alert/simplified-not-abandoned-eu-corporate-sustainability-after-omnibus-i-package', tier: 'Commentary', low: true },
    ghgpReq: { label: 'GHG Protocol Corporate Standard, Chapter 9 required information (Deloitte DART summary)', url: 'https://dart.deloitte.com/USDART/home/publications/deloitte/additional-deloitte-guidance/greenhouse-gas-protocol-reporting-considerations/chapter-4-calculating-ghg-emissions-choosing/4-3-reporting', tier: 'Commentary on the standard', low: true },
    ghgpList: { label: 'GHG Protocol Corporate Standard requirements checklist (Exponential Roadmap)', url: 'https://exponentialroadmap.org/wp-content/uploads/2025/12/GHGP-Corporate-Standard-Requirements.pdf', tier: 'Commentary on the standard', low: true },
    ghgpGwp: { label: 'GHG Protocol, IPCC Global Warming Potential Values, v2.0 (Aug 2024)', url: 'https://ghgprotocol.org/sites/default/files/2024-08/Global-Warming-Potential-Values%20%28August%202024%29.pdf', tier: 'Standard body' },
    epaBoundary: { label: 'US EPA, Determine Organizational Boundaries (GHG Protocol consolidation approaches)', url: 'https://epa.gov/climateleadership/determine-organizational-boundaries', tier: 'Government (US)' },
    sebiMaster: { label: 'SEBI Master Circular for LODR compliance, updated 30 Jan 2026', url: 'https://www.sebi.gov.in/legal/master-circulars/jan-2026/master-circular-for-compliance-with-the-provisions-of-the-securities-and-exchange-board-of-india-listing-obligations-and-disclosure-requirements-regulations-2015-by-listed-entities_99432.html', tier: 'Regulator' },
    sebiMar25: { label: 'SEBI circular of 28 March 2025: assessment or assurance, value chain, green credits', url: 'https://www.sebi.gov.in/legal/circulars/mar-2025/measures-to-facilitate-ease-of-doing-business-with-respect-to-framework-for-assurance-or-assessment-esg-disclosures-for-value-chain-and-introduction-of-voluntary-disclosure-on-green-credits_93102.html', tier: 'Regulator' },
    kpmgBrsr: { label: 'KPMG India, Accounting and Auditing Update, February 2026 (BRSR Core glide path)', url: 'https://assets.kpmg.com/content/dam/kpmgsites/in/pdf/2026/02/aau-accounting-and-auditing-update-february-2026.pdf.coredownload.inline.pdf', tier: 'Commentary', low: true },
    pibMop: { label: 'Ministry of Power (PIB), Carbon Credit Trading Scheme, 5 Feb 2026', url: 'https://pib.gov.in/PressReleasePage.aspx?PRID=2223703', tier: 'Government of India' },
    cctsSep: { label: 'Corpseed, GHG Emission Intensity Target (Amendment) Rules 2026, G.S.R. 794(E)', url: 'https://www.corpseed.com/law-update/greenhouse-gas-emission-intensity-amendment-rules-2026', tier: 'Commentary', low: true },
    cctsSteel: { label: 'LKS, GEI targets for 255 iron and steel units (revised draft of 26 June 2026)', url: 'https://sustainability.lkslaw.com/insights/gei-targets-iron-steel', tier: 'Law firm', low: true },
    cercCcc: { label: 'Khaitan & Co, CERC Carbon Credit Certificate Regulations 2026', url: 'https://www.mondaq.com/india/renewables/1767018/carbon-credits-enter-the-market-indias-first-regulatory-framework-for-exchange-traded-carbon-credit-certificate', tier: 'Law firm', low: true },
    spCcts: { label: 'S&P Global, Indian carbon market advances verification (21 Oct 2026)', url: 'https://www.spglobal.com/energy/en/news-research/latest-news/energy-transition/102126-indian-carbon-market-advances-verification-as-first-credit-issuance-nears', tier: 'Press', low: true },
    epaIeCbam: { label: 'EPA Ireland (national CBAM authority), CBAM certificates', url: 'https://www.epa.ie/our-services/licensing/climate-change/eu-carbon-border-adjustment-mechanism/cbam-certificates/', tier: 'EU member-state authority' },
    cbamDown: { label: 'European Parliament Legislative Observatory, CBAM downstream extension (2025/0419(COD))', url: 'https://oeil.europarl.europa.eu/oeil/en/document-summary?id=1879956', tier: 'EU institution' },
    jdCbam: { label: 'Jones Day, the CBAM definitive phase (March 2026)', url: 'https://www.jonesday.com/de/insights/2026/03/the-cbam-definitive-phase-between-regulatory-ambition-and-political-hesitation', tier: 'Law firm', low: true },
    omnibusCms: { label: 'CMS, Omnibus I Directive (EU) 2026/470', url: 'https://cms.law/en/lux/legal-updates/final-adoption-of-omnibus-i-directive-simplifying-csrd-and-csddd', tier: 'Law firm', low: true },
    esrsAct: { label: 'EFRAG, Commission delegated acts on revised ESRS and the voluntary standard (3 July 2026)', url: 'https://www.efrag.org/en/news-and-calendar/news/european-commission-publishes-delegated-act-on-revised-esrs-and-voluntary-sustainability-reporting', tier: 'EU advisory body' },
    esrsOJ: { label: 'Linklaters, revised ESRS and voluntary standard published in the Official Journal (21 September 2026)', url: 'https://sustainablefutures.linklaters.com/post/102o1ou/eu-csrd-revised-esrs-and-voluntary-reporting-standard-are-published-in-the-offic', tier: 'Law firm', low: true },
    esrsCouncil: { label: 'Council of the EU, Delegated Regulation C(2026) 5010 final (revised ESRS)', url: 'https://data.consilium.europa.eu/doc/document/ST-11667-2026-INIT/en/pdf', tier: 'EU institution' },
    eudrNews: { label: 'European Commission, EUDR simplification package (4 May 2026)', url: 'https://ec.europa.eu/newsroom/env/items/935544/', tier: 'EU institution' },
    eudrA2m: { label: 'Access2Markets, EUDR delay until December 2026', url: 'https://trade.ec.europa.eu/access-to-markets/en/news/delay-until-december-2026-and-other-developments-implementation-eudr-regulation', tier: 'EU institution' },
    beeDc: { label: 'BEE, notified designated-consumer sectors and thresholds (up to S.O. 2523(E) of 6 June 2023)', url: 'https://beeindia.gov.in/sites/default/files/List%20of%20DCs%20for%20RCO_based%20on%20the%20threshold%20limit%20of%20energy%20consumption%20defined%20in%20EC%20Act%202001.pdf', tier: 'Regulator' },
    mopEc: { label: 'Ministry of Power, rules and notifications under the Energy Conservation Act (including RCO)', url: 'https://powermin.gov.in/en/content/rulesregulations-under-energy-conservation-act-2001', tier: 'Government of India' },
    steelTax: { label: 'Ministry of Steel, Green Steel Taxonomy (released 12 Dec 2024, notified 23 Dec 2024)', url: 'https://steel.gov.in/node/157', tier: 'Government of India' },
    steelStars: { label: 'Ministry of Steel, Green Steel Initiative: star ratings', url: 'https://steel.gov.in/node/680', tier: 'Government of India' },
    issbSp: { label: 'S&P Global, where the world stands on ISSB adoption (August 2026)', url: 'https://www.spglobal.com/sustainable1/en/insights/research-reports/issb-q3-2026', tier: 'Commentary', low: true },
    ghgpCons: { label: 'GHG Protocol, public consultations and revision timeline', url: 'https://ghgprotocol.org/public-consultations', tier: 'Standard body' }
  };

  /* ---------- helpers on answers ---------- */
  var RANK_START = { top150: 2023, top250: 2024, top500: 2025, top1000: 2026 };
  var RANK_LABEL = { top150: 'top 150', top250: 'top 250', top500: 'top 500', top1000: 'top 1,000' };
  function fyStart(fy) { var m = /(\d{4})/.exec(fy || ''); return m ? parseInt(m[1], 10) : null; }
  function ccts(a) {
    var s = a.i_sub, acts = a.i_acts || [], out = [];
    if (a.c_country !== 'India') return out;
    if (s === 'Textiles and apparel') out.push({ n: 'Textiles', st: 'notified' });
    if (s === 'Cement and building materials' && anyOf(acts, ['Clinker production', 'Cement grinding or blending'])) out.push({ n: 'Cement', st: 'notified' });
    if (s === 'Aluminium and other metals' && anyOf(acts, ['Primary aluminium smelting', 'Secondary aluminium (recycling)'])) out.push({ n: 'Aluminium', st: 'notified' });
    if (s === 'Paper and pulp') out.push({ n: 'Pulp and paper', st: 'notified' });
    if (s === 'Chemicals and fertilisers') {
      if (has(acts, 'Chlor-alkali')) out.push({ n: 'Chlor-alkali', st: 'notified' });
      if (has(acts, 'Petrochemicals')) out.push({ n: 'Petrochemicals', st: 'notified' });
      if (has(acts, 'Fertilisers')) out.push({ n: 'Fertilisers', st: 'pending' });
    }
    if (s === 'Oil and gas' && has(acts, 'Refining')) out.push({ n: 'Petroleum refining', st: 'notified' });
    if (s === 'Iron and steel') out.push({ n: 'Iron and steel', st: 'draft' });
    return out;
  }
  function cbamSector(a) {
    var s = a.i_sub, acts = a.i_acts || [];
    return s === 'Iron and steel' || s === 'Aluminium and other metals' ||
      (s === 'Cement and building materials' && anyOf(acts, ['Clinker production', 'Cement grinding or blending'])) ||
      (s === 'Chemicals and fertilisers' && has(acts, 'Fertilisers'));
  }
  function isEU(a) { return CTRY.isEU(a.c_country); }
  function isIndia(a) { return a.c_country === 'India'; }
  function listedTop(a) { return a.c_country === 'India' && a.c_listed === 'Yes' && !!RANK_START[a.c_rank]; }
  function protectedSize(a) { return ['1–49', '50–249', '250–999'].indexOf(a.c_employees) >= 0; }


  /* ---------- designated consumers (Energy Conservation Act): sectors and thresholds read from BEE's notified list ---------- */
  var DC_TABLE = { 'Aluminium': 7500, 'Integrated cement unit': 30000, 'Cement grinding unit': 10000, 'Hotels': 500, 'Airports': 500, 'Chlor-alkali': 12000, 'Fertiliser': 30000, 'Iron and steel': 20000, 'Pulp and paper': 7500, 'Petroleum refinery': 90000, 'Petrochemical unit with gas or naphtha crackers': 100000, 'Railway workshops': 750, 'Textiles': 3000, 'Polymers': 10000, 'Sugar': 10000, 'Alkali chemicals, inorganic chemicals, organic chemicals, pesticides, dyes and pigments (each)': 3000, 'Pharmaceuticals (active ingredients)': 3000, 'Ceramic': 5000, 'Glass': 10000, 'Zinc': 20000, 'Copper': 10000, 'Port trust': 500, 'Dairy': 2500, 'Automobile assembly unit': 3000, 'Tyre manufacturer': 7000, 'Forging': 1500, 'Foundry': 5000, 'Refractories': 3000 };
  function dcMatch(a) {
    if (a.c_country !== 'India') return [];
    var s = a.i_sub || '', acts = a.i_acts || [], k = [];
    function add() { for (var i = 0; i < arguments.length; i++) k.push({ n: arguments[i], t: DC_TABLE[arguments[i]] }); }
    if (s === 'Textiles and apparel') add('Textiles');
    else if (s === 'Iron and steel') add('Iron and steel');
    else if (s === 'Aluminium and other metals') add('Aluminium', 'Zinc', 'Copper');
    else if (s === 'Metal products and fabrication') add('Forging', 'Foundry');
    else if (s === 'Cement and building materials') { if (has(acts, 'Clinker production')) add('Integrated cement unit'); if (has(acts, 'Cement grinding or blending')) add('Cement grinding unit'); if (!k.length) add('Integrated cement unit', 'Cement grinding unit'); }
    else if (s === 'Glass and ceramics') add('Glass', 'Ceramic');
    else if (s === 'Chemicals and fertilisers') { if (has(acts, 'Fertilisers')) add('Fertiliser'); if (has(acts, 'Chlor-alkali')) add('Chlor-alkali'); if (has(acts, 'Petrochemicals')) add('Petrochemical unit with gas or naphtha crackers'); if (!k.length) add('Alkali chemicals, inorganic chemicals, organic chemicals, pesticides, dyes and pigments (each)'); }
    else if (s === 'Pharmaceuticals') add('Pharmaceuticals (active ingredients)');
    else if (s === 'Paper and pulp') add('Pulp and paper');
    else if (s === 'Oil and gas' && has(acts, 'Refining')) add('Petroleum refinery');
    else if (s === 'Sugar and ethanol') add('Sugar');
    else if (s === 'Dairy') add('Dairy');
    else if (s === 'Automotive and engineering') add('Automobile assembly unit');
    else if (s === 'Plastics and rubber') add('Tyre manufacturer');
    else if (/hotel/i.test(s)) add('Hotels');
    else if (/ports/i.test(s)) add('Port trust');
    return k;
  }
  function dcText(a) {
    var m = dcMatch(a);
    if (!m.length) return '';
    return ' Your sector appears in the notified list with these thresholds, in tonnes of oil equivalent a year: ' + m.map(function (x) { return x.n + ' ' + x.t.toLocaleString('en-IN'); }).join('; ') + '. Units at or above the threshold are designated consumers. Confirm with BEE or your State Designated Agency.';
  }
  var CCTS_NOTE = {
    'Textiles': 'Textile and refinery targets were amended on 21 Sep 2026 (G.S.R. 794(E)): the FY 2025-26 targets were removed and the FY 2026-27 targets kept.',
    'Petroleum refining': 'Textile and refinery targets were amended on 21 Sep 2026 (G.S.R. 794(E)): the FY 2025-26 targets were removed and the FY 2026-27 targets kept.',
    'Iron and steel': 'Iron and steel targets for 255 units are a revised draft of 26 June 2026, for FY 2026-27 only. The comment period ended in late August and no final notification was found on 26 Nov 2026.',
    'Fertilisers': 'No fertiliser targets have been notified: they were in the June 2025 draft but not in the final rules.'
  };
  function cctsNote(c) {
    var seen = {}, out = [];
    c.forEach(function (x) { var t = CCTS_NOTE[x.n]; if (t && !seen[t]) { seen[t] = 1; out.push(t); } });
    return ' ' + (out.length ? out.join(' ') + ' ' : '') + 'Targets run against an FY 2023-24 baseline. CERC notified the carbon-certificate trading rules on 27 Feb 2026; the first certificates had not yet been issued in the latest source read (21 Oct 2026).';
  }
  var CBAM_WATCH = ' Certificates go on sale from 1 February 2027 and 2026 imports are settled in 2027. A proposal to add about 180 downstream steel and aluminium goods from 1 January 2028 is not law yet: the Council and Parliament have taken positions and talks are pending.';

  /* ---------- rules: each returns {st, why} ---------- */
  var ST = { applies: 'Applies to you', soon: 'Applies from a later year', likely: 'Likely asked of you', check: 'Needs checking', voluntary: 'Voluntary', not: 'Does not apply' };
  var RULES = [
    { id: 'brsr', title: 'BRSR: sustainability section of the annual report', src: ['sebiMaster', 'sebi2025', 'sebiCirc'],
      eval: function (a) {
        if (a.c_country !== 'India') return { st: 'not', why: 'BRSR is a rule of Indian stock exchanges. The company is headquartered outside India.' };
        if (a.c_listed === 'Yes') {
          if (a.c_rank === 'outside') return { st: 'not', why: 'Listed, but outside the top 1,000 companies by market capitalisation, so BRSR is not mandatory.' };
          if (!RANK_START[a.c_rank]) return { st: 'check', why: 'BRSR is mandatory for the top 1,000 listed companies by market capitalisation. Confirm your rank.' };
          return { st: 'applies', why: 'The company is in the top 1,000 listed companies by market capitalisation, so BRSR is mandatory.' };
        }
        if (a.u_buyer === 'in_listed') return { st: 'likely', why: 'The company is not listed, so BRSR is not mandatory for it. A listed customer may still ask for the data.' };
        return { st: 'not', why: 'BRSR applies to listed companies. This company is not listed.' };
      } },
    { id: 'brsrcore', title: 'BRSR Core: assessment or assurance of nine ESG attributes', src: ['sebiMaster', 'sebiMar25', 'sebiCirc', 'sebiAnnex', 'kpmgBrsr'],
      eval: function (a) {
        if (!listedTop(a)) return { st: 'not', why: 'BRSR Core assurance follows the BRSR rule, which applies to the top 1,000 listed companies.' };
        var start = RANK_START[a.c_rank], fy = fyStart(a.g_period);
        var label = 'FY ' + start + '-' + String(start + 1).slice(2);
        if (fy == null) return { st: 'check', why: 'Choose a reporting year to see whether the assurance phase-in has reached you.' };
        if (fy >= start) return { st: 'applies', why: 'Companies in the ' + RANK_LABEL[a.c_rank] + ' band are covered from ' + label + '. Your chosen year is covered. Since the SEBI circular of 28 March 2025 the requirement is assessment or assurance, and the glide path ends with the top 1,000 in FY 2026-27.' };
        return { st: 'soon', why: 'Companies in the ' + RANK_LABEL[a.c_rank] + ' band are covered from ' + label + ', which is after your chosen year.' };
      } },
    { id: 'vchain', title: 'BRSR Core: value-chain disclosures', src: ['sebiMar25', 'sebiMaster', 'sebi2025', 'sebiCirc'],
      eval: function (a) {
        if (listedTop(a) && (a.c_rank === 'top150' || a.c_rank === 'top250')) return { st: 'voluntary', why: 'SEBI relaxed this in March 2025. Value-chain disclosures are voluntary for the top 250 from FY 2025-26, and assessment or assurance of them is voluntary from FY 2026-27. Partners counted are those at or above 2% of purchases or sales.' };
        if (a.u_buyer === 'in_listed') return { st: 'likely', why: 'A listed customer may ask for value-chain data. SEBI made these disclosures voluntary, so a request is a customer request, not a legal duty on you.' };
        return { st: 'not', why: 'Value-chain disclosures sit with the largest listed companies. No such link was reported.' };
      } },
    { id: 'ccts', title: 'India Carbon Credit Trading Scheme: compliance mechanism', src: ['pibCcts', 'pibMop', 'cctsSep', 'cctsSteel', 'cercCcc', 'spCcts', 'icap', 'dteSteel'],
      eval: function (a) {
        if (a.c_country !== 'India') return { st: 'not', why: 'The scheme covers plants in India.' };
        var c = ccts(a);
        if (!c.length) return { st: 'not', why: 'No notified or planned compliance sector matches your industry and activities.' };
        var names = c.map(function (x) { return x.n; }).join(', ');
        var note = cctsNote(c);
        if (a.o_ccts === 'Yes') return { st: 'applies', why: 'Your plant is named as an obligated entity in the ' + names + ' sector. Intensity targets are legally binding.' + note };
        if (a.o_ccts === 'No') return { st: 'voluntary', why: 'The ' + names + ' sector is covered, but your plant is not named. The voluntary offset mechanism remains open to you.' + note };
        return { st: 'check', why: 'The ' + names + ' sector is covered, and only named plants are obligated. Check the schedule of the GHG Emission Intensity Target Rules for your plant.' + note };
      } },
    { id: 'ccts_offset', title: 'CCTS offset mechanism (earning carbon credits)', src: ['pibCcts', 'pibMop', 'icap'],
      eval: function (a) {
        if (a.c_country !== 'India') return { st: 'not', why: 'The scheme covers projects in India.' };
        return { st: 'voluntary', why: 'Entities not obligated under the compliance mechanism may register projects voluntarily to seek carbon credit certificates.' };
      } },
    { id: 'dc', title: 'Energy Conservation Act: designated consumer duties', src: ['ecAct', 'beeNotif', 'beeDc'],
      eval: function (a) {
        if (a.c_country !== 'India') return { st: 'not', why: 'The Act applies in India.' };
        var dct = dcText(a);
        if (a.o_dc === 'Yes') return { st: 'applies', why: 'As a designated consumer you can be directed to get an energy audit by an accredited energy auditor, appoint an energy manager, and furnish energy-use information.' + dct };
        if (a.o_dc === 'No') return { st: 'not', why: 'The company is not a designated consumer, so these duties do not apply. An energy audit is still useful voluntarily.' + (dct ? ' You answered No. If your annual energy use is at or above your sector threshold, check again.' + dct : '') };
        if (a.o_dc === 'Not sure') return { st: 'check', why: 'Designated consumers are energy-intensive units notified by the government. Check with the Bureau of Energy Efficiency or your state designated agency.' + dct };
        if (dct) return { st: 'check', why: 'Your sector is one that BEE has notified. Whether the company is a designated consumer depends on its annual energy use.' + dct };
        return { st: 'voluntary', why: 'Energy audits are voluntary unless the company is notified as a designated consumer.' };
      } },
    { id: 'cbam', title: 'EU Carbon Border Adjustment Mechanism (CBAM)', src: ['ecCbam', 'ecCbamDef', 'ecAtm', 'epaIeCbam', 'cbamDown', 'jdCbam'],
      eval: function (a) {
        var real = (a.o_cbam_goods || []).filter(function (x) { return x !== 'unsure'; });
        if (isEU(a)) {
          if (a.o_cbam_import === 'Yes' && real.length) return { st: 'applies', why: 'CBAM\'s definitive regime began on 1 January 2026. As an EU importer the obligation falls on you: importers above 50 tonnes of CBAM goods a year need authorisation and must surrender certificates.' + CBAM_WATCH };
          if (a.o_cbam_import === 'Yes') return { st: 'check', why: 'You import goods into the EU. Check the customs codes: cement, iron and steel, aluminium, fertilisers, electricity and hydrogen are covered, and some downstream products too.' };
          if (a.o_cbam_import === 'Not sure') return { st: 'check', why: 'CBAM falls on EU importers of covered goods. Check whether any of your imports are in scope.' };
          return { st: 'not', why: 'CBAM falls on importers. You reported no imports from outside the EU.' };
        }
        if (a.i_sector !== 'manufacturing' && a.i_sector !== 'energy') return { st: 'not', why: 'CBAM covers goods: cement, iron and steel, aluminium, fertilisers, electricity and hydrogen.' };
        if (a.o_eu_sales === 'No') return { st: 'not', why: 'The company does not sell into the EU. CBAM obligations fall on EU importers.' };
        if (cbamSector(a) && real.length) return { st: 'likely', why: 'CBAM\'s definitive regime began on 1 January 2026. The EU importer carries the obligation, and importers above 50 tonnes a year will ask you for verified plant-level emissions data. Where verified data is missing, EU default values are used, and they are usually higher.' + CBAM_WATCH };
        if (cbamSector(a)) return { st: 'check', why: 'Your sector makes CBAM goods. Confirm the customs codes of what you sell into the EU, since downstream products can also be in scope.' };
        return { st: 'not', why: 'Your products are not in a CBAM goods category. If you make articles from steel or aluminium, check their customs codes.' };
      } },
    { id: 'csrd40a', title: 'EU CSRD: reporting for non-EU groups', src: ['csrdOeil', 'omnibusCms', 'esrsAct', 'esrsOJ', 'esrsCouncil', 'csrdWC'],
      eval: function (a) {
        if (isEU(a)) return { st: 'not', why: 'The company is based in the EU, so the EU company rule above applies instead.' };
        if (a.c_eu !== 'Yes') return { st: 'not', why: 'The company has no EU subsidiary or branch, so group-level EU reporting does not reach it.' };
        if (a.c_eu_turnover === 'ge200' && a.c_eu_group === 'ge450') return { st: 'applies', why: 'EU turnover above €450 million and an EU subsidiary or branch above €200 million brings a non-EU group into CSRD reporting under the Omnibus I thresholds.' };
        if (a.c_eu_turnover === 'unsure' || a.c_eu_group === 'unsure') return { st: 'check', why: 'Both EU turnover figures decide this. Confirm them with finance.' };
        return { st: 'not', why: 'EU turnover is below the thresholds (above €450 million for the group and above €200 million for the EU subsidiary or branch).' };
      } },
    { id: 'csrdcap', title: 'EU value-chain cap for smaller suppliers', src: ['csrdOeil', 'omnibusCms', 'esrsAct', 'esrsOJ', 'esrsCouncil', 'csrdWC'],
      eval: function (a) {
        var eu = a.u_buyer === 'eu' || a.r_cs_ask === 'Yes';
        if (!eu) return { st: 'not', why: 'No EU customer data request was reported.' };
        if (protectedSize(a)) return { st: 'likely', why: 'Companies with up to 1,000 employees in the value chain of a reporting company can decline requests beyond the voluntary standard for smaller companies. Answer with that standard. The Commission adopted the voluntary standard as a delegated act on 3 July 2026, and summaries report it was published in the Official Journal on 21 September 2026.' };
        if (a.c_employees === '1,000 or more') return { st: 'check', why: 'The cap protects companies with 1,000 employees or fewer. Check your exact headcount.' };
        return { st: 'check', why: 'Employee numbers decide whether the cap protects you.' };
      } },
    { id: 'ghg', title: 'GHG Protocol Corporate Standard', src: ['ghgpReq', 'ghgpList', 'ghgpGwp', 'ghgpCons'],
      eval: function () { return { st: 'voluntary', why: 'A voluntary standard, and the calculation base that BRSR Core, carbon-market and buyer requests all rely on.' }; } },
    { id: 'gri', title: 'GRI Standards', src: [],
      eval: function () { return { st: 'voluntary', why: 'A voluntary framework. FriVis offers it as a cross-reference only.' }; } },
    { id: 'issb', title: 'ISSB IFRS S2 (climate disclosures)', src: ['issbSp'],
      eval: function (a) { return { st: 'check', why: (a.c_country === 'India' ? 'India has not made IFRS S1 and S2 mandatory: the BRSR does not incorporate them. Treat the standard as voluntary and a useful cross-reference.' : 'Adoption depends on the jurisdiction. About 35 jurisdictions had adopted the standards by 22 July 2026, but FriVis has not checked yours, so treat it as voluntary until confirmed.') }; } },
    { id: 'csrdeu', title: 'EU CSRD: reporting for companies based in the EU', src: ['csrdOeil', 'omnibusCms', 'esrsAct', 'esrsOJ', 'esrsCouncil', 'csrdWC'],
      eval: function (a) {
        if (!isEU(a)) return { st: 'not', why: 'The company is not headquartered in an EU member state.' };
        if (a.c_eu_hq_big === 'Yes' && a.c_employees === '1,000 or more') return { st: 'applies', why: 'After the Omnibus I changes, CSRD covers EU companies with more than 1,000 employees and net turnover above €450 million. Both appear to be met. Confirm your member state\'s transposition (member states have about 12 months from 18 March 2026) and whether you are a subsidiary covered at group level. The revised, shorter ESRS apply from financial year 2027, with early use allowed for 2026.' };
        if (a.c_eu_hq_big === 'unsure') return { st: 'check', why: 'Net turnover decides this. Confirm the figure with finance.' };
        return { st: 'likely', why: 'Below the new CSRD thresholds (more than 1,000 employees and net turnover above €450 million) you are probably not directly covered. Larger EU customers may still send you data requests, and the voluntary standard for smaller companies is the usual answer.' };
      } },
    { id: 'eudr', title: 'EU Deforestation Regulation (EUDR)', src: ['eudrNews', 'eudrA2m'], quiet: true,
      eval: function (a) {
        var s = a.i_sub || '';
        var com = ['Plantations (tea, coffee, rubber, palm, spices)', 'Livestock farming', 'Forestry and logging', 'Wood and furniture', 'Paper and pulp'].indexOf(s) >= 0 || s === 'Food and beverage processing';
        if (!com) return { st: 'not', why: 'The EUDR covers cattle, cocoa, coffee, oil palm, rubber, soya and wood, and products made from them. Nothing in your industry points to those.' };
        if (isEU(a)) return { st: 'check', why: 'If you place these commodities or products on the EU market, or trade them, you carry operator or trader duties from 30 December 2026 (30 June 2027 for micro and small operators). Check your product codes.' };
        if (a.o_eu_sales === 'Yes') return { st: 'likely', why: 'EU buyers will be the operators. Expect requests for plot locations and proof the goods are deforestation-free from 30 December 2026. The Commission confirmed on 4 May 2026 that the date has not moved.' };
        if (a.o_eu_sales === 'No') return { st: 'not', why: 'You do not sell into the EU, and the EUDR falls on those who place goods on the EU market.' };
        return { st: 'check', why: 'Your industry can make covered commodities or products. Check whether any of it reaches the EU.' };
      } },
    { id: 'rco', title: 'Renewable Consumption Obligation (Energy Conservation Act)', src: ['mopEc', 'beeDc'], quiet: true,
      eval: function (a) {
        if (a.c_country !== 'India') return { st: 'not', why: 'The obligation is an Indian rule.' };
        if (a.o_dc === 'Yes' || a.o_dc === 'Not sure') return { st: 'check', why: 'The Ministry of Power set a renewable consumption obligation for designated consumers under section 14 of the Energy Conservation Act, in force from 1 April 2024. Targets come from the notification, and compliance is reported to the State Designated Agency and audited. FriVis has not loaded the targets, so check the current notification for your sector.' };
        return { st: 'not', why: 'The obligation sits with designated consumers. Yours is not one, as far as you reported.' };
      } },
    { id: 'gsteel', title: 'India Green Steel Taxonomy', src: ['steelTax', 'steelStars'], quiet: true,
      eval: function (a) {
        if (a.c_country !== 'India' || a.i_sub !== 'Iron and steel') return { st: 'not', why: 'The taxonomy is for steel made in India.' };
        return { st: 'voluntary', why: 'A rating, not a duty. Steel made at under 2.2 tonnes of CO2e per tonne of finished steel (all three scopes) can be rated: 3 stars from 2.0 to 2.2, 4 stars from 1.6 to 2.0, 5 stars below 1.6.' };
      }
    }
  ];
  var RULE_SETS = { ghg: ['ghg'], scope3: ['ghg'], brsr: ['brsr', 'brsrcore', 'vchain'], ccts: ['ccts', 'ccts_offset', 'dc', 'gsteel'], cbam: ['cbam'], csrd: ['csrdeu', 'csrdcap', 'csrd40a'], energy: ['dc', 'rco'], fw: ['eudr'] };

  /* per rule: when it was last checked against sources, and what is still moving (proposed, draft or unconfirmed) */
  var RULE_META = {
    brsr: { watch: 'The SEBI Master Circular of 30 Jan 2026 consolidates the BRSR text. No change to the top-1,000 rule was found.' },
    brsrcore: { watch: 'ICAI is preparing sustainability assurance standards (approved by its Central Council in September 2026, per press). Provider and assurance rules may change.' },
    vchain: { watch: 'Value-chain rules were relaxed in March 2025. Read SEBI for any later change before you rely on this.' },
    ccts: { watch: 'Iron and steel is a revised draft (26 June 2026). Fertiliser has no targets. Refinery and textile targets were amended on 21 Sep 2026. Certificate trading had not started in the latest source read.' },
    ccts_offset: { watch: 'The Indian Carbon Market Portal was launched on 21 March 2026 (ICAP). Offset methodologies and registration status should be checked on the BEE and carbon-market portals.' },
    dc: { watch: 'The sector list FriVis holds runs to S.O. 2523(E) of 6 June 2023. A legal-update service reports a BEE notice of 29 Oct 2026 that sets 31 Dec 2026 for annual energy consumption reports from 27 notified sectors. That summary was read, but not the notice on BEE\'s own site.' },
    cbam: { watch: 'The downstream extension (about 180 goods from 1 Jan 2028) is a proposal: Council position 12 June 2026, Parliament position 15 September 2026, talks pending. Not law.' },
    csrdeu: { watch: 'Law-firm and audit-firm summaries report that the revised ESRS (Delegated Regulation (EU) 2026/1563) were published in the Official Journal on 21 September 2026 and entered into force on 10 November 2026. They apply to financial years starting on or after 1 January 2027, with the first reports in 2028. For a financial year starting in 2026, a company in scope may use the existing ESRS or the revised set. The Official Journal text itself was not opened here.' },
    csrd40a: { watch: 'The same revised ESRS apply to non-EU groups. Entry into force on 10 November 2026 is reported by law-firm and audit-firm summaries, not checked in the Official Journal here.' },
    csrdcap: { watch: 'The voluntary standard (Delegated Regulation (EU) 2026/1560) was published in the Official Journal on 21 September 2026 and enters into force three days after publication, according to law-firm and audit-firm summaries. Its cap on value-chain requests applies to financial years starting on or after 1 January 2027. The Official Journal text itself was not opened here.' },
    issb: { watch: 'About 35 jurisdictions had adopted ISSB standards by 22 July 2026 (S&P). India has not made them mandatory.' },
    ghg: { watch: 'The Scope 2 revision (hourly matching, deliverability) is a proposal under consultation, and a consolidated draft Corporate Standard is expected for consultation in Q2 2027. The 2015 guidance stays in force until then.' },
    eudr: { watch: 'The Commission has proposed dropping leather from the covered goods. That is not law yet.' },
    rco: { watch: 'The obligation was amended on 27 Sept 2025 and BEE has published draft operating procedures. Targets are not loaded in FriVis.' },
    gsteel: { watch: 'The star bands are in the Ministry of Steel notification of 23 Dec 2024.' }
  };
  function ruleById(id) { return RULES.filter(function (r) { return r.id === id; })[0]; }
  function evalRule(id, a) { var r = ruleById(id); var e = r.eval(a); var m = RULE_META[id] || {}; return { id: id, title: r.title, src: r.src, st: e.st, why: e.why, quiet: !!r.quiet, chk: m.chk || CHECKED, watch: m.watch || '' }; }

  /* ---------- parts of a report ---------- */
  var PART_NAMES = { ghg: 'GHG emissions inventory (Scope 1 and 2)', scope3: 'Scope 3 value-chain screening and estimate', brsr: 'BRSR and BRSR Core readiness', ccts: 'Carbon market and energy scheme screening', cbam: 'EU carbon border (CBAM) data pack', csrd: 'EU buyer data requests (CSRD and VSME)', energy: 'Energy audit report', fw: 'Framework readiness checks (SBTi, CDP, ISSB, GRI, ESRS and more)' };
  MODM.NEW_PARTS.forEach(function (p) { PART_NAMES[p] = MODM.PARTS[p]; RULE_SETS[p] = []; });
  function partsOf(a) {
    if (a.g_report === 'master') return (a.r_master || []).filter(function (k) { return PART_NAMES[k]; });
    return PART_NAMES[a.g_report] ? [a.g_report] : [];
  }
  function wants(a, k) { return a.g_report === k || (a.g_report === 'master' && has(a.r_master, k)); }
  function rulesForParts(a) {
    var ids = ['ghg'];
    partsOf(a).forEach(function (p) { (RULE_SETS[p] || []).forEach(function (r) { if (ids.indexOf(r) < 0) ids.push(r); }); });
    if (has(a.p_xref, 'GRI Standards')) ids.push('gri');
    if (has(a.p_xref, 'ISSB IFRS S2')) ids.push('issb');
    return ids.map(function (id) { return evalRule(id, a); }).filter(function (e) { return !(e.quiet && e.st === 'not'); });
  }
  function chipFor(a, key) {
    function pick(id) { var e = evalRule(id, a); return { st: e.st, label: ST[e.st] }; }
    if (key === 'ghg' || key === 'scope3') return { st: 'voluntary', label: key === 'ghg' ? 'Voluntary, and the base for the rest' : 'Voluntary, and often asked by buyers' };
    if (key === 'brsr') { var b = pick('brsr'); return b; }
    if (key === 'ccts') { var c = pick('ccts'); return c.st === 'not' ? pick('dc') : c; }
    if (key === 'cbam') return pick('cbam');
    if (key === 'csrd') { var d0 = pick('csrdeu'); if (d0.st === 'applies') return d0; var d = pick('csrd40a'); return d.st === 'applies' ? d : pick('csrdcap'); }
    if (key === 'energy') { var e = pick('dc'); return e.st === 'applies' || e.st === 'check' ? e : { st: 'voluntary', label: 'Voluntary' }; }
    if (key === 'fw') return { st: 'voluntary', label: 'You pick the frameworks; each is checked' };
    if (MODM.PARTS[key]) return { st: 'voluntary', label: key === 'social' ? 'Voluntary, except the India CSR test' : 'Voluntary: a planning and tracking tool' };
    return { st: 'voluntary', label: 'Combines the parts you choose' };
  }

  /* ---------- questions ---------- */
  var Q = [];
  function q(o) { o.req = o.req !== false; Q.push(o); }
  var W = function (k) { return function (a) { return wants(a, k); }; };
  var anyPart = function (a) { return partsOf(a).length > 0; };

  q({ id: 'u_name', stage: 'about', type: 'text', label: 'What is your name?', placeholder: 'Your name' });
  q({ id: 'u_role', stage: 'about', type: 'choice', label: 'What is your role?', options: [['owner', 'Owner or director'], ['esg', 'Sustainability or ESG lead'], ['finance', 'Finance or compliance'], ['plant', 'Plant or operations head'], ['consultant', 'Consultant or auditor'], ['other', 'Student or other']] });
  q({ id: 'u_purpose', stage: 'about', type: 'choice', label: 'Why are you here today?', options: [['buyer', 'A customer or buyer is asking us for data'], ['regulator', 'A regulator requires a report'], ['savings', 'We want to cut energy costs and emissions'], ['investor', 'Investors or lenders have asked'], ['voluntary', 'We want to start on our own']] });
  q({ id: 'u_buyer', stage: 'about', type: 'choice', label: 'Who is asking you for data?', options: [['in_listed', 'An Indian listed company'], ['eu', 'A company in the EU'], ['overseas', 'A company elsewhere overseas'], ['unsure', 'Not sure']], show: function (a) { return a.u_purpose === 'buyer'; } });
  q({ id: 'u_client', stage: 'about', type: 'choice', label: 'Are you preparing this for a client company?', options: [['yes', 'Yes, for a client'], ['no', 'No, for my own company']], show: function (a) { return a.u_role === 'consultant'; } });
  q({ id: 'u_clientnote', stage: 'about', type: 'note', text: 'Answer the next questions about the client company, not your own firm.', show: function (a) { return a.u_role === 'consultant' && a.u_client === 'yes'; } });

  q({ id: 'c_name', stage: 'company', type: 'text', label: 'What is the company\'s name?', placeholder: 'Legal name' });
  q({ id: 'c_form', stage: 'company', type: 'select', label: 'What is its legal form?', options: LEGAL });
  q({ id: 'c_country', stage: 'company', type: 'select', label: 'In which country is it headquartered?', help: 'Pick from the list of all countries and territories.', options: CTRY.list });
  q({ id: 'c_state', stage: 'company', type: 'text', req: false, label: 'State, province or city of the head office (optional)', show: function (a) { return !!a.c_country; } });
  q({ id: 'c_nonote', stage: 'company', type: 'note', text: 'FriVis has checked rules for India and the EU. For your country it still prepares the GHG inventory, the Scope 3 estimate and the energy audit report, and it lists what it did not judge. Local rules are not assessed.', show: function (a) { return !!a.c_country && !isIndia(a) && !isEU(a); } });
  q({ id: 'c_listed', stage: 'company', type: 'choice', label: 'Is it listed on a stock exchange?', options: YN, show: function (a) { return !!a.c_country; } });
  q({ id: 'c_rank', stage: 'company', type: 'choice', label: 'Where does it rank among listed companies by market capitalisation?', options: [['top150', 'Top 150'], ['top250', '151 to 250'], ['top500', '251 to 500'], ['top1000', '501 to 1,000'], ['outside', 'Outside the top 1,000'], ['unsure', 'Not sure']], show: function (a) { return isIndia(a) && a.c_listed === 'Yes'; } });
  q({ id: 'c_fy', stage: 'company', type: 'choice', label: 'When does its financial year end?', options: ['31 March', '31 December', '30 June', '30 September', 'Other'] });
  q({ id: 'c_turnover', stage: 'company', type: 'choice', label: 'What is its annual turnover (about, in US dollars)?', help: 'Use the year\'s average exchange rate.', options: ['Under US$1 million', 'US$1–10 million', 'US$10–50 million', 'US$50–500 million', 'Above US$500 million'] });
  q({ id: 'c_employees', stage: 'company', type: 'choice', label: 'How many people does it employ?', options: ['1–49', '50–249', '250–999', '1,000 or more'] });
  q({ id: 'c_eu_hq_big', stage: 'company', type: 'choice', label: 'Is its net turnover above €450 million?', options: [['Yes', 'Yes'], ['No', 'No'], ['unsure', 'Not sure']], show: function (a) { return isEU(a); } });
  q({ id: 'c_group', stage: 'company', type: 'choice', label: 'Does it have subsidiaries or joint ventures?', options: YN });
  q({ id: 'c_boundary', stage: 'company', type: 'choice', label: 'Which approach should decide whose emissions count?', help: 'The GHG Protocol allows three. Pick one and keep it every year.', options: [{ v: 'equity', label: 'Equity share', desc: APPR_TEXT.equity }, { v: 'financial', label: 'Financial control', desc: APPR_TEXT.financial }, { v: 'operational', label: 'Operational control', desc: APPR_TEXT.operational }], show: function (a) { return a.c_group === 'Yes'; } });
  q({ id: 'c_eu', stage: 'company', type: 'choice', label: 'Does it have a subsidiary or branch in the EU?', options: YN, show: function (a) { return !!a.c_country && !isEU(a); } });
  q({ id: 'c_eu_turnover', stage: 'company', type: 'choice', label: 'How much turnover does that EU subsidiary or branch make?', options: [['lt200', 'Under €200 million'], ['ge200', '€200 million or more'], ['unsure', 'Not sure']], show: function (a) { return a.c_eu === 'Yes' && !isEU(a); } });
  q({ id: 'c_eu_group', stage: 'company', type: 'choice', label: 'How much turnover does the whole group make in the EU?', options: [['lt450', 'Under €450 million'], ['ge450', '€450 million or more'], ['unsure', 'Not sure']], show: function (a) { return a.c_eu === 'Yes' && !isEU(a); } });

  q({ id: 'i_sector', stage: 'industry', type: 'choice', label: 'Which part of the economy is the company in?', options: TAX.sectorOptions() });
  q({ id: 'i_sub', stage: 'industry', type: 'select', label: 'Which best describes it?', options: function (a) { return SUBS[a.i_sector] || []; }, show: function (a) { return !!a.i_sector; } });
  q({ id: 'i_acts', stage: 'industry', type: 'multi', label: 'What does it do? Tick all that apply.', options: function (a) { return ACTS[a.i_sub] || []; }, show: function (a) { return !!ACTS[a.i_sub]; } });
  q({ id: 'i_srcs', stage: 'industry', type: 'multi', label: 'Which of these emission sources does the company have? Tick all that apply.', help: 'These are the sources usual for your industry. They decide what the report asks for and what it says it could not calculate.', options: function (a) { return srcOptions(a); }, show: function (a) { return !!a.i_sub && srcOptions(a).length > 1; } });
  q({ id: 'i_desc', stage: 'industry', type: 'text', label: 'In one sentence, what does the company make or do?', placeholder: 'For example: cotton fabric for garment makers', show: function (a) { return !!a.i_sub; } });

  var SITE_FIELDS = [
    { k: 'name', label: 'Site name', type: 'text', req: true },
    { k: 'type', label: 'Type', type: 'select', options: FAC_TYPES, req: true },
    { k: 'country', label: 'Country', type: 'select', options: CTRY.list, req: true },
    { k: 'place', label: 'State or city', type: 'text', req: false },
    { k: 'held', label: 'Held', type: 'select', options: HELD, req: true }
  ];
  q({ id: 'o_sites', stage: 'ops', type: 'rows', label: 'List your sites', help: 'Plants, offices, warehouses, farms, shops: any place that uses energy. You can add more later.', fields: SITE_FIELDS, addLabel: 'Add a site' });
  q({ id: 'o_energy', stage: 'ops', type: 'multi', label: 'Which energy sources do your sites use?', options: ENERGY });
  q({ id: 'o_meters', stage: 'ops', type: 'choice', label: 'How do you record energy use today?', options: [['bills', 'Utility bills and fuel purchase records only'], ['submeters', 'Meters on main equipment or sections'], ['ems', 'An energy monitoring system'], ['none', 'We do not record it systematically']] });
  q({ id: 'o_prev', stage: 'ops', type: 'choice', label: 'Has the company measured its emissions before?', options: [['No', 'No, this is the first time'], ['Yes', 'Yes, in an earlier year']] });
  q({ id: 'o_refrig', stage: 'ops', type: 'choice', label: 'Do your sites use refrigeration, air conditioning or chillers?', options: YNS });
  q({ id: 'o_dg', stage: 'ops', type: 'choice', label: 'Do you run diesel generators or other captive power?', options: YN });
  q({ id: 'o_re', stage: 'ops', type: 'multi', label: 'Do you use renewable electricity?', options: ['Rooftop or on-site solar', 'Power purchase or open-access contract', 'Renewable energy certificates or green tariff', '!None of these'] });

  var T = function (a) { return a.i_sub === 'Textiles and apparel' && has(a.i_acts, 'Wet processing (dyeing, printing, finishing)'); };
  var BOILER = ['Coal', 'Biomass (wood, husk, briquettes)', 'Natural gas', 'Furnace oil or LDO', 'Electricity', '!We have no boilers'];
  q({ id: 'o_tx_boiler', stage: 'ops', type: 'multi', label: 'Which fuels do your boilers or thermal-oil heaters burn?', options: BOILER, show: T });
  q({ id: 'o_tx_etp', stage: 'ops', type: 'choice', label: 'Do you run an effluent treatment plant?', options: YN, show: T });
  q({ id: 'o_tx_water', stage: 'ops', type: 'multi', label: 'Where does your process water come from?', options: ['Borewell or groundwater', 'Municipal supply', 'Surface water', 'Recycled water'], show: T });
  q({ id: 'o_st_scrap', stage: 'ops', type: 'choice', label: 'How much of your steel comes from scrap?', options: ['All or most from scrap', 'About half', 'Little or none (ore-based)'], show: function (a) { return a.i_sub === 'Iron and steel'; } });
  q({ id: 'o_st_captive', stage: 'ops', type: 'choice', label: 'Do you have a captive power plant?', options: YN, show: function (a) { return a.i_sub === 'Iron and steel'; } });
  q({ id: 'o_al_power', stage: 'ops', type: 'choice', label: 'Where does your smelting or melting electricity come from?', options: ['Grid only', 'Captive coal power', 'Captive renewable power', 'A mix'], show: function (a) { return a.i_sub === 'Aluminium and other metals'; } });
  q({ id: 'o_cm_fuel', stage: 'ops', type: 'multi', label: 'Which fuels fire your kiln?', options: ['Coal', 'Petroleum coke', 'Waste-derived alternative fuels', 'Gas', '!We have no kiln'], show: function (a) { return a.i_sub === 'Cement and building materials'; } });
  q({ id: 'o_cm_whr', stage: 'ops', type: 'choice', label: 'Do you have waste heat recovery?', options: YN, show: function (a) { return a.i_sub === 'Cement and building materials'; } });
  q({ id: 'o_ch_proc', stage: 'ops', type: 'choice', label: 'Do you have emissions that come from reactions, not from burning fuel?', options: YNS, show: function (a) { return a.i_sub === 'Chemicals and fertilisers'; } });
  q({ id: 'o_ch_etp', stage: 'ops', type: 'choice', label: 'Do you run an effluent treatment plant?', options: YN, show: function (a) { return a.i_sub === 'Chemicals and fertilisers'; } });
  q({ id: 'o_ph_solv', stage: 'ops', type: 'choice', label: 'Do you use or incinerate solvents on site?', options: YNS, show: function (a) { return a.i_sub === 'Pharmaceuticals'; } });
  q({ id: 'o_ph_hvac', stage: 'ops', type: 'choice', label: 'Do clean rooms and air handling dominate your electricity use?', options: YNS, show: function (a) { return a.i_sub === 'Pharmaceuticals'; } });
  q({ id: 'o_au_melt', stage: 'ops', type: 'choice', label: 'Do you run melting furnaces?', options: ['Induction furnace', 'Cupola or fuel-fired furnace', 'No melting'], show: function (a) { return a.i_sub === 'Automotive and engineering'; } });
  q({ id: 'o_au_paint', stage: 'ops', type: 'choice', label: 'Do you run painting or coating lines?', options: YN, show: function (a) { return a.i_sub === 'Automotive and engineering'; } });
  q({ id: 'o_au_oem', stage: 'ops', type: 'choice', label: 'Do you supply a large vehicle or equipment maker?', options: YN, show: function (a) { return a.i_sub === 'Automotive and engineering'; } });
  q({ id: 'o_pp_fuel', stage: 'ops', type: 'multi', label: 'Which fuels run your steam boilers?', options: BOILER, show: function (a) { return a.i_sub === 'Paper and pulp'; } });
  q({ id: 'o_pp_liquor', stage: 'ops', type: 'choice', label: 'Do you recover chemicals by burning black liquor?', options: YNS, show: function (a) { return a.i_sub === 'Paper and pulp' && has(a.i_acts, 'Pulp mill'); } });
  q({ id: 'o_dy_cold', stage: 'ops', type: 'choice', label: 'Which refrigerant runs your cold chain?', options: ['Ammonia', 'HFC refrigerants', 'Both', 'Not sure'], show: function (a) { return a.i_sub === 'Dairy' || a.i_sub === 'Food and beverage processing' || a.i_sub === 'Meat, poultry and seafood processing'; } });
  q({ id: 'o_dy_boiler', stage: 'ops', type: 'multi', label: 'Which fuels run your boilers?', options: BOILER, show: function (a) { return a.i_sub === 'Dairy' || a.i_sub === 'Food and beverage processing' || a.i_sub === 'Meat, poultry and seafood processing' || a.i_sub === 'Sugar and ethanol'; } });
  q({ id: 'o_dy_farms', stage: 'ops', type: 'choice', label: 'Do you own animals or farms?', options: ['We only buy milk', 'We own some animals or farms', 'Members keep the animals under our cooperative'], show: function (a) { return a.i_sub === 'Dairy'; } });
  q({ id: 'o_it_dc', stage: 'ops', type: 'choice', label: 'Do you run your own data centre?', options: ['Own data centre', 'Server rooms only', 'Cloud only'], show: function (a) { return a.i_sector === 'it' || a.i_sub === 'Fintech and payments'; } });
  q({ id: 'o_it_cloud', stage: 'ops', type: 'multi', label: 'Which cloud providers do you use?', options: ['AWS', 'Microsoft Azure', 'Google Cloud', 'Others', '!None'], show: function (a) { return a.i_sector === 'it' || a.i_sub === 'Fintech and payments'; } });
  q({ id: 'o_it_travel', stage: 'ops', type: 'choice', label: 'How much business travel does the company do?', options: ['A lot, with regular flights', 'Some', 'Little'], show: function (a) { return a.i_sector === 'it' || a.i_sector === 'prof' || a.i_sector === 'finance'; } });
  q({ id: 'o_fin_book', stage: 'ops', type: 'choice', label: 'Do you hold a lending, investment or insurance portfolio?', help: 'For financial firms the largest emissions are usually in the portfolio (Scope 3, category 15), not in the offices.', options: YN, show: function (a) { return a.i_sector === 'finance'; } });
  q({ id: 'o_hs_beds', stage: 'ops', type: 'choice', label: 'Does the facility have in-patient beds?', options: YN, show: function (a) { return a.i_sector === 'health'; } });
  q({ id: 'o_cn_sites', stage: 'ops', type: 'choice', label: 'Do you run heavy equipment or temporary power on construction sites?', options: YN, show: function (a) { return a.i_sector === 'construction'; } });
  q({ id: 'o_ag_area', stage: 'ops', type: 'choice', label: 'Do you farm or manage land yourselves?', options: ['Yes, owned or leased land', 'Only contract growers', 'No land'], show: function (a) { return a.i_sector === 'agri'; } });
  q({ id: 'o_mn_type', stage: 'ops', type: 'choice', label: 'How is the mine worked?', options: ['Open cast or open pit', 'Underground', 'Both', 'Quarry only'], show: function (a) { return a.i_sector === 'mining'; } });
  q({ id: 'o_tr_mode', stage: 'ops', type: 'multi', label: 'Which vehicles or craft do you operate?', options: ['Trucks or vans', 'Cars or buses', 'Trains', 'Ships or boats', 'Aircraft', 'Two-wheelers', '!None, we use outside carriers only'], show: function (a) { return a.i_sector === 'transport'; } });
  q({ id: 'o_pu_owner', stage: 'ops', type: 'choice', label: 'What kind of body is it?', options: ['Government department', 'Local body', 'Public-sector enterprise', 'Non-profit', 'Other'], show: function (a) { return a.i_sector === 'public'; } });

  q({ id: 'o_dc', stage: 'ops', type: 'choice', label: 'Is the company a designated consumer under the Energy Conservation Act?', help: 'Energy-intensive units notified by the government, including those under the PAT scheme, are designated consumers.', options: YNS, show: function (a) { return isIndia(a) && (a.i_sector === 'manufacturing' || a.i_sector === 'energy' || a.i_sector === 'mining'); } });
  q({ id: 'o_ccts', stage: 'ops', type: 'choice', label: 'Is one of your plants named in the notified list of obligated entities for your sector?', help: 'Sector targets under India\'s carbon market name individual plants.', options: YNS, show: function (a) { return ccts(a).length > 0; } });
  q({ id: 'o_eu_sales', stage: 'ops', type: 'choice', label: 'Do you sell products to customers in the EU, directly or through traders?', options: YNS, show: function (a) { return !isEU(a) && (a.i_sector === 'manufacturing' || a.i_sector === 'energy'); } });
  q({ id: 'o_cbam_import', stage: 'ops', type: 'choice', label: 'Do you import goods into the EU from outside the EU?', options: YNS, show: function (a) { return isEU(a); } });
  q({ id: 'o_cbam_goods', stage: 'ops', type: 'multi', label: 'Which of these do you sell or import?', options: [['cement', 'Cement or clinker'], ['steel', 'Iron or steel products'], ['alu', 'Aluminium products'], ['fert', 'Fertilisers'], ['unsure', '!Not sure of the product codes']], show: function (a) { return (!isEU(a) && cbamSector(a) && a.o_eu_sales && a.o_eu_sales !== 'No') || (isEU(a) && a.o_cbam_import === 'Yes'); } });

  var REPORT_OPTIONS = [
    { v: 'ghg', label: 'GHG emissions inventory (Scope 1 and 2)', desc: 'Direct and purchased-energy emissions by gas, following the GHG Protocol. The base for every other report.' },
    { v: 'scope3', label: 'Scope 3 value-chain screening and estimate', desc: 'All 15 categories: what is relevant to you, what can be estimated now, and what to collect.' },
    { v: 'energy', label: 'Energy audit report', desc: 'Where the energy goes, the monthly pattern, the energy cost, and saving measures with payback and return.' },
    { v: 'brsr', label: 'BRSR and BRSR Core readiness', desc: 'Where you stand against the SEBI sustainability reporting format.' },
    { v: 'ccts', label: 'Carbon market and energy scheme screening', desc: 'Whether India\'s carbon market or the energy audit rules cover you.' },
    { v: 'cbam', label: 'EU carbon border (CBAM) data pack', desc: 'The plant-level emissions data your EU buyers will ask for, or what an importer must do.' },
    { v: 'csrd', label: 'EU requirements (CSRD and VSME)', desc: 'Whether EU reporting rules reach you, and what to prepare when EU customers ask for data.' },
    { v: 'fw', label: 'Framework readiness checks', desc: 'For the frameworks you pick (SBTi, CDP, ISSB, UK SRS, ESRS, GRI, EUDR, India EPR and more): does it reach you, what it asks for, what FriVis already holds, what to collect.' },
    { v: 'master', label: 'ESG master report', desc: 'One document combining the parts you choose.' }
  ];
  REPORT_OPTIONS.splice.apply(REPORT_OPTIONS, [REPORT_OPTIONS.length - 1, 0].concat(MODM.NEW_PARTS.map(function (p) { return { v: p, label: MODM.PARTS[p], desc: MODM.PART_DESC[p] }; })));
  q({ id: 'g_report', stage: 'goal', type: 'choice', label: 'Which report do you want?', options: REPORT_OPTIONS, chips: true });
  q({ id: 'g_period', stage: 'goal', type: 'choice', label: 'Which year should it cover?', options: ['FY 2025-26', 'FY 2024-25', 'FY 2023-24', 'FY 2026-27 (in progress)', 'Calendar year 2025', 'Calendar year 2024', 'Another 12-month period'] });
  q({ id: 'g_audience', stage: 'goal', type: 'multi', label: 'Who will read it?', options: ['Our own management', 'A customer or buyer', 'A regulator or exchange', 'A lender or investor', 'An auditor or assurance provider'] });
  q({ id: 'g_deadline', stage: 'goal', type: 'choice', label: 'When do you need it?', options: ['Within a month', 'Within three months', 'No fixed date'] });


  q({ id: 'r_fw', stage: 'details', type: 'multi', label: 'Which frameworks do you want checked?', help: 'Pick every framework a buyer, investor, bank or regulator has mentioned. Each gets its own readiness table.', options: FWM.LIST.map(function (f) { return [f.id, f.name]; }), show: W('fw') });
  q({ id: 'r_master', stage: 'details', type: 'multi', label: 'Which parts should the master report include?', options: Object.keys(PART_NAMES).map(function (k) { return [k, PART_NAMES[k]]; }), show: function (a) { return a.g_report === 'master'; } });
  q({ id: 'r_ar', stage: 'details', type: 'choice', label: 'Which IPCC report should the warming potentials come from?', help: 'Your regulator or buyer may require a specific one. If unsure, take the latest.', options: [{ v: 'ar6', label: 'AR6 (2021)', desc: 'The latest. The GHG Protocol recommends it.' }, { v: 'ar5', label: 'AR5 (2014)', desc: 'Still used by some inventories.' }, { v: 'ar4', label: 'AR4 (2007)', desc: 'Used by some older rules.' }], show: anyPart });
  q({ id: 'r_re_buy', stage: 'details', type: 'choice', label: 'Do you buy renewable electricity through contracts or certificates?', help: 'If you do, the GHG Protocol asks for Scope 2 to be reported two ways, location-based and market-based.', options: YN, show: anyPart });
  q({ id: 'r_base', stage: 'details', type: 'choice', label: 'Which year will be your base year?', help: 'The base year is the comparison point for all later years.', options: ['This reporting year (first inventory)', 'An earlier year with reliable data', 'Not decided yet'], show: W('ghg') });

  q({ id: 'r_br_why', stage: 'details', type: 'choice', label: 'Why do you need BRSR information?', options: ['A listed customer asks us for value-chain data', 'We plan to list', 'A lender or investor asked', 'Voluntary reporting'], show: function (a) { return wants(a, 'brsr') && !listedTop(a); } });
  q({ id: 'r_br_prev', stage: 'details', type: 'choice', label: 'Has the company filed a BRSR before?', options: YN, show: function (a) { return wants(a, 'brsr') && listedTop(a); } });
  q({ id: 'r_br_core', stage: 'details', type: 'multi', label: 'Which BRSR Core areas do you already have data for?', options: BRSR_CORE.concat(['!None yet']), show: W('brsr') });
  q({ id: 'r_br_prov', stage: 'details', type: 'choice', label: 'Has an assurance or assessment provider been appointed?', options: YNS, show: function (a) { return wants(a, 'brsr') && listedTop(a); } });

  var CC = function (a) { return wants(a, 'ccts') && ccts(a).length > 0 && a.o_ccts !== 'No'; };
  q({ id: 'r_cc_base', stage: 'details', type: 'choice', label: 'Do you have production and emissions data for FY 2023-24, the baseline year?', options: ['Yes, complete', 'Partly', 'No'], show: CC });
  q({ id: 'r_cc_mon', stage: 'details', type: 'choice', label: 'Do you track energy and emissions per tonne of product today?', options: ['Yes, regularly', 'Occasionally', 'No'], show: CC });
  q({ id: 'r_cc_off', stage: 'details', type: 'choice', label: 'Are you interested in earning carbon credits through projects?', options: ['Yes', 'Maybe later', 'No'], show: function (a) { return wants(a, 'ccts') && (ccts(a).length === 0 || a.o_ccts === 'No'); } });

  q({ id: 'r_cb_route', stage: 'details', type: 'choice', label: 'How do you make the goods?', options: function (a) {
    if (a.i_sub === 'Iron and steel') return ['Blast furnace route', 'Sponge iron plus furnace', 'Scrap-based electric furnace', 'More than one route'];
    if (a.i_sub === 'Aluminium and other metals') return ['Primary smelting', 'Secondary (recycled)', 'Both'];
    if (a.i_sub === 'Cement and building materials') return ['Clinker plant', 'Grinding only'];
    if (a.i_sub === 'Chemicals and fertilisers') return ['Ammonia-based fertilisers', 'Other fertilisers'];
    return ['Not sure'];
  }, show: function (a) { return wants(a, 'cbam') && !isEU(a); } });
  q({ id: 'r_cb_data', stage: 'details', type: 'choice', label: 'Do you measure emissions plant by plant today?', options: ['Yes, with records', 'Partly', 'No'], show: function (a) { return wants(a, 'cbam') && !isEU(a); } });
  q({ id: 'r_cb_ver', stage: 'details', type: 'choice', label: 'Has anyone independent verified your plant emissions?', options: YNS, show: function (a) { return wants(a, 'cbam') && !isEU(a); } });
  q({ id: 'r_cb_prec', stage: 'details', type: 'choice', label: 'Do you buy intermediate materials that carry emissions, such as pig iron, clinker or alumina?', options: YNS, show: function (a) { return wants(a, 'cbam') && !isEU(a); } });
  q({ id: 'r_cb_buyers', stage: 'details', type: 'text', req: false, label: 'Which EU buyers or suppliers are involved? (optional)', show: W('cbam') });

  q({ id: 'r_en_goal', stage: 'details', type: 'choice', label: 'What is the main reason for the audit?', options: ['Cut energy cost', 'Cut emissions', 'Meet a legal audit requirement', 'Support a loan or subsidy application'], show: W('energy') });
  q({ id: 'r_en_loads', stage: 'details', type: 'multi', label: 'Which equipment uses most of your energy?', options: ['Motors and pumps', 'Compressed air', 'Boilers and steam', 'Furnaces or kilns', 'Cooling and air conditioning', 'Lighting', 'Servers and IT equipment', 'Process machinery', 'Other'], show: W('energy') });
  q({ id: 'r_en_prev', stage: 'details', type: 'choice', label: 'Has an energy audit been done before?', options: ['No', 'Yes, within 3 years', 'Yes, longer ago'], show: W('energy') });
  q({ id: 'r_en_currency', stage: 'details', type: 'text', label: 'Which currency are your energy costs in?', placeholder: 'For example: INR, USD, EUR', show: W('energy') });

  q({ id: 'r_cs_ask', stage: 'details', type: 'choice', label: 'Has a customer already sent you a sustainability questionnaire?', options: YNS, show: W('csrd') });
  q({ id: 'r_cs_req', stage: 'details', type: 'multi', label: 'What do they ask for?', options: ['Energy and emissions', 'Water and waste', 'Workforce and safety', 'Supplier due diligence', 'Policies and governance', '!Not sure'], show: W('csrd') });

  /* ----- data stage ----- */
  var NEED = anyPart;
  q({ id: 'd_prod_qty', stage: 'data', type: 'number', req: false, label: 'How much did you produce or deliver in the year? (optional, used for intensity)', unitField: 'd_prod_unit', unitHelp: 'Unit, for example tonnes, units, rooms, MWh', show: NEED });
  q({ id: 'd_fuels_have', stage: 'data', type: 'choice', label: 'Do you have records of fuel burned in the year?', help: 'Fuel in boilers, furnaces, generators, kilns, vehicles and machinery. Electricity is asked next.', options: [['yes', 'Yes, I know the quantities'], ['spend', 'I know only the amount spent'], ['none', 'No records yet'], ['nofuel', 'We burn no fuel']], show: NEED });
  q({ id: 'd_fuels_gap', stage: 'data', type: 'note', text: 'No fuel records yet? You can still go on. If you drew a plant map, FriVis uses the fuel typed into each furnace, boiler and generator. You can also add a line below with your own reasoned estimate (for example 40 litres a week, entered as a yearly quantity) and mark it "My own estimate". Both routes are marked as estimates in the report and listed as assumptions. Best of all: fuel purchase invoices, fuel-card statements or tank dip logs for the year, which replace the estimates.', show: function (a) { return NEED(a) && a.d_fuels_have === 'none'; } });
  q({ id: 'd_fuels', stage: 'data', type: 'rows', req: false, rowDefault: { mode: 'qty' }, label: 'Fuel burned in the year', help: 'One line per fuel and use. For the amount spent, give the price per unit as well; FriVis works out the quantity and lists it as an estimate.', addLabel: 'Add a fuel',
    fields: [
      { k: 'fuel', label: 'Fuel', type: 'select', options: FAC.FUELS.map(function (f) { return [f.id, f.name]; }), req: true },
      { k: 'use', label: 'Used in', type: 'select', options: [['stationary', 'Boilers, furnaces, generators, kilns'], ['mobile', 'Vehicles and moving machinery']], req: true },
      { k: 'unit', label: 'Unit', type: 'select', options: function (row) { var f = fuelById(row.fuel); return f ? FAC.UNITS[f.cls].map(function (u) { return [u[0], u[1]]; }) : []; }, req: true },
      { k: 'mode', label: 'You know', type: 'select', options: [['qty', 'The quantity'], ['spend', 'Only the amount spent']], req: true },
      { k: 'qty', label: 'Quantity in the year', type: 'number', show: function (r) { return r.mode !== 'spend'; }, req: true },
      { k: 'basis', label: 'Basis', type: 'select', options: BASIS, show: function (r) { return r.mode !== 'spend'; }, req: true },
      { k: 'spend', label: 'Amount spent in the year', type: 'number', show: function (r) { return r.mode === 'spend'; }, req: true },
      { k: 'price', label: 'Price per unit', type: 'number', show: function (r) { return r.mode === 'spend'; }, req: true }
    ], show: function (a) { return NEED(a) && (a.d_fuels_have === 'yes' || a.d_fuels_have === 'spend' || a.d_fuels_have === 'none'); } });
  q({ id: 'd_elec_have', stage: 'data', type: 'choice', label: 'Do you have records of electricity bought in the year?', options: [['yes', 'Yes, I know the units used'], ['spend', 'I know only the amount paid'], ['none', 'No records yet'], ['noelec', 'We buy no electricity']], show: NEED });
  q({ id: 'd_elec_gap', stage: 'data', type: 'note', text: 'No bills yet? You can still go on. If you drew a plant map, FriVis estimates the electricity you buy from the map (rating, load and running hours of each machine) and marks Scope 2 as an estimate. You can also add a line below with your own reasoned estimate of the yearly units and mark it "My own estimate". Best of all: 12 months of electricity bills for each site, which replace the estimates.', show: function (a) { return NEED(a) && a.d_elec_have === 'none'; } });
  q({ id: 'd_elec', stage: 'data', type: 'rows', req: false, rowDefault: { mode: 'qty' }, label: 'Electricity bought in the year', addLabel: 'Add a line',
    fields: [
      { k: 'site', label: 'Site (optional)', type: 'text', req: false },
      { k: 'mode', label: 'You know', type: 'select', options: [['qty', 'The units used'], ['spend', 'Only the amount paid']], req: true },
      { k: 'qty', label: 'Units used in the year', type: 'number', show: function (r) { return r.mode !== 'spend'; }, req: true },
      { k: 'unit', label: 'Unit', type: 'select', options: ['kWh', 'MWh'], show: function (r) { return r.mode !== 'spend'; }, req: true },
      { k: 'spend', label: 'Amount paid in the year', type: 'number', show: function (r) { return r.mode === 'spend'; }, req: true },
      { k: 'tariff', label: 'Average price per kWh', type: 'number', show: function (r) { return r.mode === 'spend'; }, req: true },
      { k: 'basis', label: 'Basis', type: 'select', options: BASIS, show: function (r) { return r.mode !== 'spend'; }, req: true }
    ], show: function (a) { return NEED(a) && (a.d_elec_have === 'yes' || a.d_elec_have === 'spend' || a.d_elec_have === 'none'); } });
  q({ id: 'd_ef', stage: 'data', type: 'number', req: false, label: 'Grid emission factor, in tonnes CO2 per MWh (optional)', help: 'FriVis has a sourced factor only for India\'s grid for some years. For any other country or year it uses the 2025 world average, marked as a screening value. Enter your national or utility factor here and name the source below, and it replaces the average.', show: function (a) { return NEED(a) && (a.d_elec_have === 'yes' || a.d_elec_have === 'spend') && !gridKnown(a); } });
  q({ id: 'd_ef_src', stage: 'data', type: 'text', req: false, label: 'Source of that factor, with its year', placeholder: 'For example: national grid operator, 2024 factor table', show: function (a) { return NEED(a) && (a.d_elec_have === 'yes' || a.d_elec_have === 'spend') && !gridKnown(a); } });
  q({ id: 'd_re', stage: 'data', type: 'rows', req: false, label: 'Renewable electricity you bought with contracts or certificates', help: 'Each line must be backed by a contract or certificate. On-site solar you use directly is not part of what you bought, so leave it out of the electricity lines above.', addLabel: 'Add an instrument',
    fields: [{ k: 'kind', label: 'Instrument', type: 'select', options: ['Power purchase or open-access contract', 'Renewable energy certificates', 'Utility green tariff'], req: true }, { k: 'qty', label: 'MWh covered', type: 'number', req: true }, { k: 'ref', label: 'Contract or certificate reference', type: 'text', req: false }],
    show: function (a) { return NEED(a) && a.r_re_buy === 'Yes'; } });
  q({ id: 'd_refrig_have', stage: 'data', type: 'choice', label: 'Do you have records of refrigerant refills?', options: [['yes', 'Yes, I know the kilograms'], ['none', 'No records yet']], show: function (a) { return NEED(a) && a.o_refrig === 'Yes'; } });
  q({ id: 'r_refrig_qty', stage: 'data', type: 'gasqty', req: false, label: 'Kilograms of each refrigerant refilled in the year', help: 'Refills replace what leaked, so they are the usual measure of the leak. The gas is on the equipment nameplate or the refill invoice.', show: function (a) { return NEED(a) && a.o_refrig === 'Yes' && a.d_refrig_have === 'yes'; } });
  q({ id: 'd_refrig_gap', stage: 'data', type: 'note', text: 'Ask your service contractor for refill invoices (kg of gas) and the nameplate gas type of each unit. Without refill kilograms the refrigerant leak is not calculated, and the report lists it as left out of the totals. FriVis applies no typical leak rate, because the right rate depends on the equipment.', show: function (a) { return NEED(a) && a.o_refrig === 'Yes' && a.d_refrig_have === 'none'; } });
  q({ id: 'r_refrig_other', stage: 'data', type: 'multi', req: false, label: 'Do you use any of these refrigerants? FriVis cannot calculate them yet.', options: FAC.REFRIG_OTHER.map(function (x) { return [x[0], x[1]]; }).concat(['!None of these']), show: function (a) { return NEED(a) && a.o_refrig === 'Yes'; } });
  q({ id: 'd_proc_note', stage: 'data', type: 'note', text: 'Your industry has emission sources that FriVis cannot calculate yet (listed in the report). They will appear as "not quantified", with what to collect.', show: function (a) { return NEED(a) && uncalcSources(a).length > 0; } });

  /* energy audit data */
  var EN = W('energy');
  q({ id: 'e_months', stage: 'data', type: 'months', req: false, label: 'Electricity used and paid each month', help: 'Twelve months of bills, in order from the start of your financial year. Leave a month blank if you do not have it.', show: EN });
  q({ id: 'e_rate', stage: 'data', type: 'number', req: false, label: 'Discount rate for judging saving measures, in % a year', help: 'The yearly return you require on money spent. Use your cost of borrowing if unsure.', show: EN });
  q({ id: 'e_measures', stage: 'data', type: 'rows', req: false, label: 'Energy-saving measures to test', help: 'For each measure, give the cost, the electricity it saves in a year, the price you pay per kWh and how many years it lasts. FriVis works out the payback, net present value and rate of return from your own numbers.', addLabel: 'Add a measure',
    fields: [{ k: 'name', label: 'Measure', type: 'text', req: true }, { k: 'invest', label: 'Cost to install', type: 'number', req: true }, { k: 'kwh', label: 'kWh saved per year', type: 'number', req: true }, { k: 'price', label: 'Price per kWh', type: 'number', req: true }, { k: 'life', label: 'Life in years (1 to 60)', type: 'number', req: true }],
    show: EN });

  /* energy conservation measures: pick from the list for this company, then give the numbers for the formula */
  function ecmOf(row) { return row && row.ecm ? ECMM.get(row.ecm) : null; }
  function ecmUses(k) { return function (r) { var m = ecmOf(r); return !!(m && m.calc && ECMM.CALC[m.calc].fields.indexOf(k) >= 0); }; }
  var ECM_FIELDS = [{ k: 'ecm', label: 'Measure', type: 'select', req: true, options: function (row, a) { return ECMM.suggest(a).map(function (m) { return [m.id, m.area + ': ' + m.name]; }); } }];
  ['n', 'w_old', 'w_new', 'shaft_kw', 'full_kw', 'cur_pct', 'speed_pct', 'comp_kw', 'leak_pct', 'target_pct', 'kw', 'hours_off', 'kwp', 'yield', 'hours', 'eff_old', 'eff_new'].forEach(function (k) {
    ECM_FIELDS.push({ k: k, label: ECMM.LABELS[k], type: 'number', req: true, show: ecmUses(k) });
  });
  var ECM_LINE = { k: 'line', label: ECMM.LABELS.line, type: 'select', req: true,
    options: function (row, a) { return (a.d_fuels || []).map(function (r, i) { var f = r && r.fuel ? fuelById(r.fuel) : null; return f ? [String(i), (i + 1) + '. ' + f.name + (r.use === 'mobile' ? ' (vehicles)' : '')] : null; }).filter(Boolean); },
    show: function (r) { var m = ecmOf(r); return !!(m && ((m.calc === 'boiler') || (!m.calc && r.etype === 'fuel'))); } };
  ECM_FIELDS.push({ k: 'etype', label: 'What does the measure save?', type: 'select', req: true, options: [['elec', 'Electricity'], ['fuel', 'A fuel you burn']], show: function (r) { var m = ecmOf(r); return !!(m && !m.calc); } });
  ECM_FIELDS.push(ECM_LINE);
  ECM_FIELDS.push({ k: 'kwh', label: 'Energy saved per year, kWh (from your own measurement or a supplier quote)', type: 'number', req: true, show: function (r) { var m = ecmOf(r); return !!(m && !m.calc); } });
  ECM_FIELDS.push({ k: 'invest', label: 'Cost to install', type: 'number', req: true });
  ECM_FIELDS.push({ k: 'price', label: 'Price per kWh of the energy saved', type: 'number', req: true });
  ECM_FIELDS.push({ k: 'life', label: 'Life in years (1 to 60)', type: 'number', req: true });
  q({ id: 'e_ecm', stage: 'data', type: 'rows', req: false, label: 'Energy conservation measures to size', help: 'Pick measures from the list for your equipment and industry. For the ones FriVis has a formula for, you give the plant data and FriVis works out the kWh saved. The report lists every measure that applies to you whether or not you size it.', addLabel: 'Add a measure', fields: ECM_FIELDS, show: EN });

  /* CBAM embedded emissions by product line */
  q({ id: 'cb_lines', stage: 'data', type: 'rows', req: false, label: 'Embedded emissions by product line', help: 'One line per product made at one installation. FriVis divides the emissions you give by the tonnes produced. This is a simple per-tonne figure, not the official calculation: the EU method uses a functional unit (for cement the clinker content, for fertilisers the nitrogen content), set out in Implementing Regulation (EU) 2025/2547. Convert before you submit.', addLabel: 'Add a product line',
    fields: [
      { k: 'product', label: 'Product group', type: 'select', req: true, options: [['cement', 'Cement or clinker'], ['steel', 'Iron or steel'], ['alu', 'Aluminium'], ['fert', 'Fertilisers'], ['h2', 'Hydrogen']] },
      { k: 'cn', label: 'Customs (CN) code', type: 'text', req: false },
      { k: 'prod', label: 'Tonnes produced in the year', type: 'number', req: true },
      { k: 'exp', label: 'Tonnes sold to the EU in the year', type: 'number', req: true },
      { k: 'direct', label: 'Direct emissions attributed to these goods, tCO2e', type: 'number', req: true },
      { k: 'mwh', label: 'Electricity used to make these goods, MWh (optional)', type: 'number', req: false },
      { k: 'ef', label: 'Your electricity factor, tCO2e per MWh (blank: country grid factor)', type: 'number', req: false },
      { k: 'prec', label: 'Emissions embedded in bought precursors (such as pig iron, clinker, alumina), tCO2e (optional)', type: 'number', req: false },
      { k: 'basis', label: 'How the direct figure was obtained', type: 'select', req: true, options: ['Measured or monitored', 'Calculated from fuel and process data', 'My own estimate'] },
      { k: 'ver', label: 'Verified by an independent body?', type: 'select', req: true, options: ['Yes', 'No'] }
    ], show: function (a) { return wants(a, 'cbam') && !isEU(a); } });

  /* ----- scope 3 ----- */
  var S3 = CALCM.S3_NAMES, S3A = CALCM.S3_ACTIVITY;
  q({ id: 's3_matrix', stage: 'scope3', type: 'matrix', label: 'What data do you have for each category?', help: 'Pick the closest answer. "No data yet" is fine: the report will say what to collect.', cats: S3, activity: S3A, show: W('scope3') });
  var BAS = ['Measured or from records', 'Supplier or third-party statement', 'My own estimate'];
  function s3rows(c) {
    var kind = S3A[c];
    var F3 = [];
    if (kind === 'travel') F3 = [{ k: 'mode', label: 'Mode', type: 'select', options: FAC.TRAVEL.map(function (t) { return [t.id, t.name]; }), req: true }, { k: 'km', label: 'Distance travelled in the year, km (all trips added)', type: 'number', req: true }, { k: 'basis', label: 'Basis', type: 'select', options: BAS, req: true }];
    if (kind === 'commute') F3 = [{ k: 'mode', label: 'Mode', type: 'select', options: FAC.TRAVEL.filter(function (t) { return ['car', 'bus', 'moto', 'rail_commuter', 'rail_transit', 'rail_ic'].indexOf(t.id) >= 0; }).map(function (t) { return [t.id, t.name]; }), req: true }, { k: 'people', label: 'People using this mode', type: 'number', req: true }, { k: 'days', label: 'Working days a year', type: 'number', req: true }, { k: 'km', label: 'One-way distance, km', type: 'number', req: true }, { k: 'basis', label: 'Basis', type: 'select', options: BAS, req: true }];
    if (kind === 'freight') F3 = [{ k: 'mode', label: 'Mode', type: 'select', options: FAC.FREIGHT.map(function (t) { return [t.id, t.name]; }), req: true }, { k: 'tonnes', label: 'Tonnes carried in the year', type: 'number', req: true }, { k: 'km', label: 'Average distance, km', type: 'number', req: true }, { k: 'basis', label: 'Basis', type: 'select', options: BAS, req: true }];
    if (kind === 'waste') F3 = [{ k: 'material', label: 'Material', type: 'select', options: FAC.WASTE.map(function (w) { return w[0]; }), req: true }, { k: 'route', label: 'What happens to it', type: 'select', options: FAC.WASTE_ROUTES.map(function (w) { return [w[0], w[1]]; }), req: true }, { k: 'tonnes', label: 'Tonnes in the year', type: 'number', req: true }, { k: 'basis', label: 'Basis', type: 'select', options: BAS, req: true }];
    var fuelOpts = FAC.FUELS.map(function (f) { return [f.id, f.name]; });
    if (kind === 'avgdata') F3 = [{ k: 'desc', label: 'What you bought', type: 'text', req: true }, { k: 'qty', label: 'Quantity in the year', type: 'number', req: true }, { k: 'unit', label: 'Unit (tonnes, litres, pieces)', type: 'text', req: true }, { k: 'ef', label: 'Emission factor, kg CO2e per unit', type: 'number', req: true }, { k: 'src', label: 'Where the factor comes from', type: 'text', req: true }, { k: 'year', label: 'Factor year', type: 'text', req: false }, { k: 'basis', label: 'Basis', type: 'select', options: BAS, req: true }];
    if (kind === 'cat3') F3 = [{ k: 'kind', label: 'Part', type: 'select', options: [['wtt_fuel', 'Upstream emissions of fuel you buy'], ['wtt_elec', 'Upstream emissions of electricity you buy'], ['tnd', 'Electricity lost in transmission and distribution']], req: true }, { k: 'qty', label: 'Quantity (fuel: in the unit of your factor; electricity: MWh)', type: 'number', req: true }, { k: 'ef', label: 'Factor, kg CO2e per unit (for losses: percent of electricity lost)', type: 'number', req: true }, { k: 'src', label: 'Where the factor or loss share comes from', type: 'text', req: true }, { k: 'year', label: 'Year', type: 'text', req: false }, { k: 'basis', label: 'Basis', type: 'select', options: BAS, req: true }];
    if (kind === 'energyuse') F3 = [{ k: 'what', label: 'Energy', type: 'select', options: [['elec', 'Electricity']].concat(fuelOpts), req: true }, { k: 'unit', label: 'Unit', type: 'select', options: function (row) { if (row.what === 'elec') return [['kWh', 'kWh'], ['MWh', 'MWh']]; var f = fuelById(row.what); return f ? FAC.UNITS[f.cls].map(function (u) { return [u[0], u[1]]; }) : []; }, req: true }, { k: 'qty', label: 'Quantity in the year', type: 'number', req: true }, { k: 'basis', label: 'Basis', type: 'select', options: BAS, req: true }];
    if (kind === 'process') F3 = [{ k: 'product', label: 'Product sold on for processing', type: 'text', req: true }, { k: 'tonnes', label: 'Tonnes sold in the year', type: 'number', req: true }, { k: 'kwh_t', label: 'Electricity your customer uses per tonne, kWh (optional)', type: 'number', req: false }, { k: 'other_kg', label: 'Fuel emissions per tonne at the customer, kg CO2e (optional)', type: 'number', req: false }, { k: 'src', label: 'Where these figures come from', type: 'text', req: true }, { k: 'basis', label: 'Basis', type: 'select', options: BAS, req: true }];
    if (kind === 'useph') F3 = [{ k: 'product', label: 'Product', type: 'text', req: true }, { k: 'units', label: 'Units sold in the year', type: 'number', req: true }, { k: 'years', label: 'Average lifetime, years', type: 'number', req: true }, { k: 'kwh_y', label: 'Electricity used per unit per year, kWh (optional)', type: 'number', req: false }, { k: 'other_kg', label: 'Fuel or leakage per unit per year, kg CO2e (optional)', type: 'number', req: false }, { k: 'src', label: 'Where these figures come from', type: 'text', req: true }, { k: 'basis', label: 'Basis', type: 'select', options: BAS, req: true }];
    if (kind === 'invest') F3 = [{ k: 'holding', label: 'Investee or holding', type: 'text', req: true }, { k: 'amount', label: 'Amount you invested or lent', type: 'number', req: true }, { k: 'denom', label: 'Investee total equity plus debt (or enterprise value), same currency', type: 'number', req: true }, { k: 'em', label: 'Investee emissions, Scope 1 and 2, tCO2e', type: 'number', req: true }, { k: 'basis', label: 'Basis', type: 'select', options: BAS, req: true }];
    return F3;
  }
  for (var c = 1; c <= 15; c++) (function (c) {
    if (CALCM.S3_SPEND.indexOf(c) >= 0) q({ id: 's3_c' + c + '_spend', stage: 'scope3', type: 'rows', req: false, label: 'Category ' + c + ': ' + S3[c] + ' (spend)', help: 'One line per kind of purchase. Pick the closest category of goods or services. For the exchange figure, work out how many US dollars at 2022 prices one unit of your currency is worth (use the average exchange rate for the year, then adjust for price changes since 2022). It is your input.', addLabel: 'Add a purchase line', fields: [{ k: 'item', label: 'Closest type of purchase', type: 'select', options: EEIOM.OPTIONS, req: true }, { k: 'spend', label: 'Amount spent in the year, your currency', type: 'number', req: true }, { k: 'usd', label: 'US dollars (2022 prices) per 1 unit of your currency', type: 'number', req: true }], show: function (a) { return wants(a, 'scope3') && a.s3_matrix && a.s3_matrix[c] === 'spend'; } });
    if (S3A[c]) q({ id: 's3_c' + c + '_act', stage: 'scope3', type: 'rows', req: false, label: 'Category ' + c + ': ' + S3[c], help: c === 12 ? 'Enter the weight of the materials in what you sold and the route they usually take when thrown away.' : (c === 9 ? 'Outbound deliveries to your customers that you do not pay for yourself.' : (c === 1 || c === 2 ? 'Quantity bought times a factor per unit that you hold (from a supplier, a product footprint or a database). The source is required.' : (c === 3 ? 'Only the parts that Scope 1 and 2 leave out. You supply the factor and its source.' : (c === 8 || c === 13 || c === 14 ? 'Energy used at the assets. Leave out anything already in your Scope 1 and 2.' : (c === 15 ? 'One line per holding.' : null))))), addLabel: 'Add a line', fields: s3rows(c), show: function (a) { return wants(a, 'scope3') && a.s3_matrix && a.s3_matrix[c] === 'activity'; } });
    q({ id: 's3_c' + c + '_fig', stage: 'scope3', type: 'rows', req: false, label: 'Category ' + c + ': ' + S3[c] + ' (figures you hold)', addLabel: 'Add a figure',
      fields: [{ k: 'desc', label: 'What it covers', type: 'text', req: true }, { k: 't', label: 'Tonnes CO2e', type: 'number', req: true }, { k: 'src', label: 'Source document', type: 'text', req: true }, { k: 'year', label: 'Year', type: 'text', req: false }, { k: 'basis', label: 'Basis', type: 'select', options: BAS, req: true }],
      show: function (a) { return wants(a, 'scope3') && a.s3_matrix && a.s3_matrix[c] === 'figures'; } });
  })(c);

  /* ----- modules ----- */
  MODM.LIST.forEach(function (m) {
    m.qs.forEach(function (o) {
      var qq = Object.assign({ stage: m.stage || 'extra', req: false }, o);
      qq.show = function (a) { return wants(a, m.part); };
      q(qq);
    });
  });

  /* ----- evidence ----- */
  q({ id: 'ev', stage: 'evidence', type: 'evidence', req: false, label: 'Documents behind your numbers' });

  q({ id: 'p_xref', stage: 'plan', type: 'multi', label: 'Should the inventory also be mapped to other frameworks?', help: 'A mapping table is added to the report. It does not change any number.', options: ['BRSR Core', 'GRI Standards', 'ISSB IFRS S2', '!No mapping'], show: anyPart });
  q({ id: 'p_reviewer', stage: 'plan', type: 'choice', label: 'Who will review the draft before it is approved?', options: ['Owner or director', 'Finance or compliance', 'Sustainability lead', 'An external consultant', 'Not decided yet'] });
  q({ id: 'p_ack', stage: 'plan', type: 'choice', label: 'FriVis will generate a draft from your answers. It will not be reviewed, approved or assured. Continue?', options: [['ok', 'Yes, generate the draft']] });

  /* ---------- helpers that need the answers ---------- */
  function fuelById(id) { for (var i = 0; i < FAC.FUELS.length; i++) if (FAC.FUELS[i].id === id) return FAC.FUELS[i]; return null; }
  function srcOptions(a) {
    var tags = TAX.tagsOf(a.i_sector, a.i_sub);
    return tags.map(function (t) { return [t, TAX.TAGS[t].label]; }).concat([['!none', '!None of these']]);
  }
  function srcTags(a) { return (a.i_srcs || []).filter(function (x) { return x !== '!none' && TAX.TAGS[x]; }); }
  function uncalcSources(a) { return srcTags(a).filter(function (t) { return !TAX.TAGS[t].calc; }); }
  function gridKnown(a) {
    var e = CALCM.electricity({ c_country: a.c_country, g_period: a.g_period, d_elec: [{ qty: 1, unit: 'MWh' }] }, { FACTORS: FAC });
    return e.ok && !e.screeningEf;   /* a screening value does not count as a known factor, so the question stays open */
  }

  /* ---------- evidence list ---------- */
  function evidenceList(a) {
    var L = [];
    function add(id, label, why, part) { L.push({ id: id, label: label, why: why, part: part }); }
    if (a.d_elec_have && a.d_elec_have !== 'noelec') add('elec', 'Electricity bills for every month of the year, for every site', 'Scope 2 and the energy audit rest on these.', 'ghg');
    if (a.d_fuels_have && a.d_fuels_have !== 'nofuel') add('fuel', 'Fuel purchase invoices, fuel-card statements or meter and tank logs', 'Scope 1 from burning fuel rests on these.', 'ghg');
    if (a.o_refrig === 'Yes') add('refrig', 'Refrigerant refill invoices and the nameplate gas of each unit', 'The refrigerant leak is calculated from kilograms refilled.', 'ghg');
    if (a.r_re_buy === 'Yes' || has(a.o_re, 'Power purchase or open-access contract') || has(a.o_re, 'Renewable energy certificates or green tariff')) add('re', 'Renewable energy contracts or certificates', 'Market-based Scope 2 needs proof of the instrument and the year it covers.', 'ghg');
    if (a.d_prod_qty) add('prod', 'Production or output records for the year', 'Needed for intensity per unit of output.', 'ghg');
    uncalcSources(a).forEach(function (t) { add('tag_' + t, TAX.TAGS[t].label + ': ' + TAX.TAGS[t].collect, 'FriVis cannot calculate this source yet. These records let a specialist do it.', 'ghg'); });
    if (wants(a, 'scope3')) for (var c = 1; c <= 15; c++) {
      var m = a.s3_matrix && a.s3_matrix[c];
      if (m && m !== 'na' && (m === 'none' || m === 'spend' || m === 'figures')) add('s3_' + c, 'Category ' + c + ' (' + S3[c] + '): ' + CALCM.S3_SUBMIT[c], m === 'figures' ? 'Backs up the figures you entered.' : 'Without this the category cannot be estimated.', 'scope3');
    }
    if (wants(a, 'energy')) {
      add('en1', 'Single-line diagram and connected-load list (motors, pumps, chillers, lighting, with ratings)', 'An energy audit needs to know where the electricity goes.', 'energy');
      add('en2', 'Previous energy audit report, if any', 'To check whether earlier recommendations were done.', 'energy');
    }
    if (wants(a, 'brsr')) add('brsr1', 'Last annual report and any previous BRSR filing', 'To map what is already reported.', 'brsr');
    if (wants(a, 'ccts') && ccts(a).length) add('cc1', 'Production and emissions data for FY 2023-24 and the name of your plant in the notified schedule', 'The baseline for the intensity target.', 'ccts');
    if (wants(a, 'cbam')) add('cb1', 'Plant-level emissions data, route of production, and any verifier\'s report', 'EU importers will ask for these.', 'cbam');
    if (wants(a, 'csrd') && a.r_cs_ask === 'Yes') add('cs1', 'The questionnaire your customer sent', 'FriVis can map your answers to it.', 'csrd');
    return L;
  }

  /* ---------- engine ---------- */
  function optionsOf(qn, a, row) {
    var raw = typeof qn.options === 'function' ? qn.options(a, row) : (qn.options || []);
    return raw.map(function (o) {
      if (typeof o === 'string') { var ex = o.charAt(0) === '!'; var t = ex ? o.slice(1) : o; return { v: t, label: t, ex: ex }; }
      if (Array.isArray(o)) { var ex2 = String(o[1]).charAt(0) === '!'; return { v: o[0], label: ex2 ? String(o[1]).slice(1) : o[1], ex: ex2 }; }
      return o;
    });
  }
  function fieldOptions(f, row, a) {
    var raw = typeof f.options === 'function' ? f.options(row, a) : (f.options || []);
    return raw.map(function (o) { return Array.isArray(o) ? { v: o[0], label: o[1] } : { v: o, label: o }; });
  }
  function fieldShown(f, row) { return f.show ? !!f.show(row) : true; }
  function isNum(x) { return typeof x === 'number' && isFinite(x) && x >= 0; }
  function rowOk(qn, row, a) {
    return qn.fields.every(function (f) {
      if (!fieldShown(f, row) || f.req === false) return true;
      var v = row[f.k];
      if (f.type === 'text') return typeof v === 'string' && v.trim().length > 0;
      if (f.type === 'number') return isNum(v) && (f.k !== 'life' || (v >= 1 && v <= 60));
      if (f.type === 'select') return fieldOptions(f, row, a).some(function (o) { return o.v === v; });
      return true;
    });
  }
  function isShown(qn, a) { return qn.show ? !!qn.show(a) : true; }
  function validValue(qn, a) {
    var v = a[qn.id];
    if (qn.type === 'note' || qn.type === 'evidence') return true;
    if (qn.type === 'text') return typeof v === 'string' && v.trim().length > 0;
    if (qn.type === 'number') return isNum(v);
    if (qn.type === 'choice' || qn.type === 'select') return optionsOf(qn, a).some(function (o) { return o.v === v; });
    if (qn.type === 'multi') { var ok = optionsOf(qn, a).map(function (o) { return o.v; }); return Array.isArray(v) && v.some(function (x) { return ok.indexOf(x) >= 0; }); }
    if (qn.type === 'rows') return Array.isArray(v) && v.length > 0 && v.every(function (r) { return rowOk(qn, r, a); });
    if (qn.type === 'gasqty') return !!v && typeof v === 'object' && Object.keys(v).some(function (g) { return isNum(v[g]) && FAC.REFRIG.some(function (x) { return x.id === g; }); });
    if (qn.type === 'matrix') return !!v && Object.keys(qn.cats).every(function (c) { return matrixOptions(c).some(function (o) { return o[0] === v[c]; }); });
    if (qn.type === 'months') return Array.isArray(v) && v.some(function (r) { return r && isNum(r.kwh); });
    return false;
  }
  function matrixOptions(c) {
    var o = [['figures', 'I have emissions figures (from suppliers or my own calculation)']];
    if (S3A[c]) o.push(['activity', 'I have activity data (distance, weight, quantities)']);
    if (CALCM.S3_SPEND.indexOf(Number(c)) >= 0) o.push(['spend', 'I have only the amount spent (spend-based estimate)']);
    o.push(['none', 'No data yet'], ['na', 'Not relevant to us']);
    return o;
  }
  function isAnswered(qn, a) { return validValue(qn, a) || qn.req === false; }
  function questionsFor(stageId, a) { return Q.filter(function (x) { return x.stage === stageId && isShown(x, a); }); }
  /* The questions a person sees: every shown question up to and including the first unanswered required one. */
  function reachable(stageId, a) {
    var out = [], active = null;
    var list = questionsFor(stageId, a);
    for (var i = 0; i < list.length; i++) {
      var x = list[i];
      out.push(x);
      if (x.type !== 'note' && x.req && !validValue(x, a)) { active = x; break; }
    }
    return { shown: out, active: active };
  }
  function stageComplete(stageId, a) {
    if (stageId === 'report') return true;
    return reachable(stageId, a).active === null;
  }
  function firstIncompleteStage(a) {
    var vs = visibleStages(a);
    for (var i = 0; i < vs.length - 1; i++) if (!stageComplete(vs[i].id, a)) return vs[i].id;
    return 'report';
  }
  function labelOf(qn, a) {
    var v = a[qn.id];
    if (qn.type === 'text') return v || '';
    if (qn.type === 'number') return isNum(v) ? String(v) + (a[qn.unitField] ? ' ' + a[qn.unitField] : '') : '';
    if (qn.type === 'choice' || qn.type === 'select') { var o = optionsOf(qn, a).filter(function (x) { return x.v === v; })[0]; return o ? o.label : ''; }
    if (qn.type === 'multi') { var m = optionsOf(qn, a); return (v || []).map(function (x) { var o2 = m.filter(function (y) { return y.v === x; })[0]; return o2 ? o2.label : x; }).join(', '); }
    if (qn.type === 'rows') return (v || []).length + ' line' + ((v || []).length === 1 ? '' : 's');
    if (qn.type === 'gasqty') return Object.keys(v || {}).map(function (g) { return g + ': ' + v[g] + ' kg'; }).join(', ');
    if (qn.type === 'matrix') return Object.keys(v || {}).length + ' of 15 categories answered';
    if (qn.type === 'months') return (v || []).filter(function (r) { return r && isNum(r.kwh); }).length + ' of 12 months';
    return '';
  }
  function qById(id) { return Q.filter(function (x) { return x.id === id; })[0]; }
  /* Drop answers that no longer belong: question hidden, option gone, or exclusive option mixed with others. Repeats until stable. */
  function prune(a0) {
    var a = JSON.parse(JSON.stringify(a0)), changed = true, guard = 0;
    while (changed && guard++ < 20) {
      changed = false;
      Q.forEach(function (qn) {
        if (!(qn.id in a)) return;
        if (!isShown(qn, a)) { delete a[qn.id]; if (qn.unitField) delete a[qn.unitField]; changed = true; return; }
        var v = a[qn.id], opts = optionsOf(qn, a), ok = opts.map(function (o) { return o.v; });
        if (qn.type === 'choice' || qn.type === 'select') { if (ok.indexOf(v) < 0) { delete a[qn.id]; changed = true; } }
        else if (qn.type === 'multi') {
          var nv = (Array.isArray(v) ? v : []).filter(function (x) { return ok.indexOf(x) >= 0; });
          var ex = opts.filter(function (o) { return o.ex && nv.indexOf(o.v) >= 0; })[0];
          if (ex && nv.length > 1) nv = [ex.v];
          if (JSON.stringify(nv) !== JSON.stringify(v)) { if (nv.length) a[qn.id] = nv; else delete a[qn.id]; changed = true; }
        } else if (qn.type === 'gasqty') {
          var keep = {}, any = false;
          FAC.REFRIG.forEach(function (g) { if (v && typeof v[g.id] === 'number') { keep[g.id] = v[g.id]; any = true; } });
          if (JSON.stringify(keep) !== JSON.stringify(v)) { if (any) a[qn.id] = keep; else delete a[qn.id]; changed = true; }
        } else if (qn.type === 'matrix') {
          var nm = {}; Object.keys(qn.cats).forEach(function (c) { if (v && matrixOptions(c).some(function (o) { return o[0] === v[c]; })) nm[c] = v[c]; });
          if (JSON.stringify(nm) !== JSON.stringify(v)) { if (Object.keys(nm).length) a[qn.id] = nm; else delete a[qn.id]; changed = true; }
        } else if (qn.type === 'rows') {
          // keep only fields that are still shown and valid options
          var nr = (Array.isArray(v) ? v : []).map(function (row) {
            var r = {}; qn.fields.forEach(function (f) { if (!fieldShown(f, row) || !(f.k in row)) return;
              if (f.type === 'select') { if (fieldOptions(f, row, a).some(function (o) { return o.v === row[f.k]; })) r[f.k] = row[f.k]; } else r[f.k] = row[f.k]; });
            return r; });
          if (JSON.stringify(nr) !== JSON.stringify(v)) { a[qn.id] = nr; changed = true; }
        }
      });
    }
    return a;
  }

  return {
    STAGES: STAGES, Q: Q, SRC: SRC, RULES: RULES, ST: ST, CHECKED: CHECKED, PART_NAMES: PART_NAMES, BRSR_CORE: BRSR_CORE, REPORT_OPTIONS: REPORT_OPTIONS, BASIS: BASIS,
    has: has, anyOf: anyOf, wants: wants, partsOf: partsOf, ccts: ccts, cbamSector: cbamSector, listedTop: listedTop, protectedSize: protectedSize, isEU: isEU, isIndia: isIndia,
    optionsOf: optionsOf, fieldOptions: fieldOptions, fieldShown: fieldShown, rowOk: rowOk, matrixOptions: matrixOptions, evidenceList: evidenceList, srcTags: srcTags, uncalcSources: uncalcSources, gridKnown: gridKnown,
    visibleStages: visibleStages, questionsFor: questionsFor, isShown: isShown, validValue: validValue, isAnswered: isAnswered, reachable: reachable, stageComplete: stageComplete,
    firstIncompleteStage: firstIncompleteStage, prune: prune, labelOf: labelOf, qById: qById, evalRule: evalRule, dcMatch: dcMatch, DC_TABLE: DC_TABLE, RULE_META: RULE_META, rulesForParts: rulesForParts, chipFor: chipFor, ruleById: ruleById
  };
})();
if (typeof module !== 'undefined') module.exports = FLOW;
