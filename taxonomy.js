/* FriVis industry list. Every sector has sub-industries, and every sub-industry carries emission-source tags.
   Tags decide which "usual sources" are suggested and which sources FriVis says it cannot yet calculate. */
var TAXONOMY = (function () {
  // tag -> what it means, what to collect, whether FriVis can calculate it today, and which Scope 3 categories it usually touches
  var TAGS = {
    combustion: { label: 'Burning fuel in boilers, furnaces, kilns, ovens or generators', calc: true, collect: 'Fuel purchase records or meter readings by fuel type', s3: [3] },
    fleet: { label: 'Company-owned or controlled vehicles and machinery', calc: true, collect: 'Fuel bills or fuel-card statements by vehicle type', s3: [3, 4] },
    refrig: { label: 'Refrigeration, air conditioning or chillers', calc: true, collect: 'Refrigerant refill invoices (kg) and the gas name on the nameplate', s3: [] },
    sf6: { label: 'Electrical switchgear containing SF6 or other insulating gases', calc: true, collect: 'Top-up records for SF6 (kg)', s3: [] },
    process: { label: 'Emissions from the process itself, not from fuel (chemical reactions, smelting, calcination, fermentation)', calc: false, collect: 'Production quantity by product and raw-material inputs. The sector method (for example the IPCC or a sector protocol) is needed.', s3: [1] },
    effluent: { label: 'Wastewater or effluent treatment', calc: false, collect: 'Effluent volume, treatment type and organic load (COD or BOD) of the plant', s3: [5] },
    solvent: { label: 'Solvents, coatings, adhesives or other volatile chemicals', calc: false, collect: 'Solvent purchase and disposal records (litres or kg, by type)', s3: [1] },
    land: { label: 'Fertiliser, soils, crop residues or land use', calc: false, collect: 'Fertiliser quantity by type, crop area, residue handling', s3: [1] },
    livestock: { label: 'Livestock (digestion and manure)', calc: false, collect: 'Animal numbers by species and age class, manure system', s3: [1] },
    mining: { label: 'Mining: fugitive methane, explosives and overburden handling', calc: false, collect: 'Coal or ore output, mine type, explosive use', s3: [] },
    fugitive_gas: { label: 'Leaks, venting and flaring of oil and gas', calc: false, collect: 'Throughput, flare volumes, vented volumes, leak survey results', s3: [11] },
    landfill: { label: 'Operating a landfill or waste-treatment site', calc: false, collect: 'Waste received by type, gas capture records', s3: [] },
    anaesthetic: { label: 'Anaesthetic and medical gases (for example nitrous oxide, desflurane)', calc: false, collect: 'Purchase or consumption records of each gas', s3: [] },
    dc: { label: 'Large electricity use by servers or network equipment', calc: true, collect: 'Metered electricity of the data centre or server rooms, and cloud-provider emissions statements', s3: [1, 2] },
    construction: { label: 'Large purchases of cement, steel, glass and other building materials', calc: false, collect: 'Bill of quantities by material and quantity', s3: [1, 2, 12] },
    ship_air: { label: 'Ships or aircraft that you own or operate', calc: false, collect: 'Fuel bunkered or uplifted by vessel or aircraft', s3: [4, 9] },
    lease: { label: 'Assets you rent from others or rent out', calc: false, collect: 'Lease schedule with floor area, and tenant or landlord energy data', s3: [8, 13] },
    invest: { label: 'Loans, investments or insurance underwriting (financed emissions)', calc: false, collect: 'Portfolio list with exposure per borrower or holding, and the investees\' emissions data', s3: [15] },
    travel: { label: 'Heavy business travel by staff', calc: true, collect: 'Travel agent report or expense data with routes and distances', s3: [6] },
    product_use: { label: 'Sold products that use energy or burn fuel after sale', calc: false, collect: 'Units sold, energy rating or fuel use, and expected life of each product', s3: [11] },
    franchise: { label: 'Franchised outlets', calc: false, collect: 'List of franchises with their energy use', s3: [14] },
    packaging: { label: 'Large use of packaging', calc: false, collect: 'Packaging weight by material per year', s3: [1, 5, 12] }
  };

  // [sector id, label, [[sub name, [tags]], ...]]
  var X = function (n, t) { return [n, t]; };
  var SECTORS = [
    ['manufacturing', 'Manufacturing', [
      X('Textiles and apparel', ['combustion', 'effluent', 'refrig', 'packaging']), X('Leather and footwear', ['combustion', 'effluent', 'solvent']),
      X('Iron and steel', ['combustion', 'process', 'fleet']), X('Aluminium and other metals', ['combustion', 'process', 'sf6']),
      X('Metal products and fabrication', ['combustion', 'solvent']), X('Cement and building materials', ['combustion', 'process', 'fleet']),
      X('Glass and ceramics', ['combustion', 'process']), X('Chemicals and fertilisers', ['combustion', 'process', 'effluent']),
      X('Pharmaceuticals', ['combustion', 'solvent', 'refrig', 'effluent']), X('Medical devices', ['combustion', 'solvent', 'refrig']),
      X('Cosmetics and personal care', ['combustion', 'refrig', 'packaging']), X('Plastics and rubber', ['combustion', 'refrig', 'packaging']),
      X('Paper and pulp', ['combustion', 'effluent', 'process']), X('Printing and packaging', ['combustion', 'solvent', 'packaging']),
      X('Wood and furniture', ['combustion', 'solvent']), X('Automotive and engineering', ['combustion', 'solvent', 'refrig', 'product_use']),
      X('Electronics and electrical', ['solvent', 'sf6', 'refrig', 'product_use']), X('Semiconductors', ['process', 'refrig', 'effluent']),
      X('Machinery and equipment', ['combustion', 'solvent', 'product_use']), X('Aerospace and defence', ['combustion', 'solvent', 'product_use']),
      X('Shipbuilding and rail equipment', ['combustion', 'solvent']), X('Dairy', ['combustion', 'refrig', 'effluent', 'packaging']),
      X('Food and beverage processing', ['combustion', 'refrig', 'effluent', 'packaging']), X('Meat, poultry and seafood processing', ['combustion', 'refrig', 'effluent']),
      X('Sugar and ethanol', ['combustion', 'process', 'effluent']), X('Brewing, distilling and soft drinks', ['combustion', 'process', 'refrig', 'effluent', 'packaging']),
      X('Tobacco', ['combustion']), X('Toys, sports goods and other consumer goods', ['combustion', 'packaging']), X('Other manufacturing', ['combustion', 'refrig'])]],
    ['agri', 'Agriculture, forestry and fishing', [
      X('Crop farming', ['land', 'fleet', 'combustion']), X('Horticulture and floriculture', ['land', 'combustion', 'refrig']),
      X('Plantations (tea, coffee, rubber, palm, spices)', ['land', 'combustion', 'fleet']), X('Livestock farming', ['livestock', 'land', 'fleet']),
      X('Poultry and egg farming', ['livestock', 'combustion']), X('Fisheries and aquaculture', ['fleet', 'combustion', 'refrig']),
      X('Forestry and logging', ['fleet', 'land']), X('Agricultural services and cold storage', ['refrig', 'combustion', 'fleet']), X('Other agriculture', ['land', 'fleet'])]],
    ['mining', 'Mining and quarrying', [
      X('Coal and lignite mining', ['mining', 'combustion', 'fleet']), X('Metal ore mining', ['mining', 'combustion', 'fleet']),
      X('Stone, sand and quarrying', ['combustion', 'fleet']), X('Salt and other minerals', ['combustion', 'fleet']),
      X('Mining services', ['fleet', 'combustion']), X('Other mining', ['mining', 'fleet'])]],
    ['energy', 'Energy', [
      X('Power generation (thermal)', ['combustion', 'sf6', 'process']), X('Renewable power', ['sf6']), X('Power transmission and distribution', ['sf6', 'fleet']),
      X('Oil and gas', ['combustion', 'fugitive_gas', 'process', 'product_use']), X('Fuel retail and distribution', ['fugitive_gas', 'fleet', 'product_use']),
      X('Hydrogen and biofuels', ['process', 'combustion']), X('Energy services', ['fleet']), X('Other energy', ['combustion', 'sf6'])]],
    ['utilities', 'Water, waste and environmental services', [
      X('Water supply', ['combustion', 'fleet']), X('Sewage and wastewater treatment', ['effluent', 'combustion']),
      X('Waste collection and recycling', ['fleet', 'combustion', 'landfill']), X('Landfill and waste-to-energy', ['landfill', 'combustion']), X('Other utilities', ['fleet'])]],
    ['construction', 'Construction and infrastructure', [
      X('Residential building contractor', ['fleet', 'combustion', 'construction']), X('Commercial building contractor', ['fleet', 'combustion', 'construction']),
      X('Roads, bridges, rail and other infrastructure', ['fleet', 'combustion', 'construction']), X('Specialist trades (electrical, plumbing, finishing)', ['fleet']),
      X('Other construction', ['fleet', 'construction'])]],
    ['realestate', 'Real estate', [
      X('Property development', ['construction', 'lease']), X('Property ownership and leasing', ['lease', 'refrig']), X('Facilities management', ['refrig', 'fleet']),
      X('Co-working and serviced offices', ['lease', 'refrig']), X('Brokerage and agencies', ['travel']), X('Other real estate', ['refrig', 'lease'])]],
    ['transport', 'Transport and logistics', [
      X('Road freight and logistics', ['fleet']), X('Passenger road transport (bus, taxi, ride-hailing)', ['fleet']), X('Rail transport', ['fleet', 'combustion']),
      X('Aviation', ['ship_air']), X('Shipping and ports', ['ship_air', 'fleet']), X('Warehousing and cold chain', ['refrig', 'fleet']),
      X('Courier and e-commerce delivery', ['fleet', 'packaging']), X('Pipelines', ['fugitive_gas']), X('Travel agencies and tour operators', ['travel']), X('Other transport', ['fleet'])]],
    ['trade', 'Wholesale and retail trade', [
      X('Grocery and supermarkets', ['refrig', 'packaging']), X('General retail and department stores', ['refrig', 'packaging']), X('Online retail', ['fleet', 'packaging']),
      X('Wholesale and distribution', ['fleet', 'refrig']), X('Vehicle sales and repair', ['fleet', 'refrig', 'product_use']), X('Franchised retail and food outlets', ['franchise', 'refrig']),
      X('Electronics and appliance retail', ['refrig', 'product_use']), X('Other trade', ['refrig'])]],
    ['hospitality', 'Hospitality, food service and leisure', [
      X('Hotels and resorts', ['combustion', 'refrig']), X('Restaurants and catering', ['combustion', 'refrig']), X('Cafés, bars and quick-service chains', ['combustion', 'refrig', 'franchise']),
      X('Entertainment, sports and recreation', ['refrig', 'combustion']), X('Events and exhibitions', ['travel']), X('Other hospitality', ['refrig'])]],
    ['it', 'Information technology', [
      X('IT and software services', ['dc', 'travel']), X('Software products and SaaS', ['dc']), X('Data centres and hosting', ['dc', 'refrig', 'sf6']),
      X('Business process outsourcing', ['travel']), X('Internet platforms and marketplaces', ['dc']), X('Electronics services and repair', ['product_use']), X('Other IT', ['dc'])]],
    ['telecom', 'Telecommunications', [
      X('Mobile and broadband operators', ['dc', 'fleet', 'refrig', 'combustion']), X('Telecom towers and infrastructure', ['combustion', 'refrig']), X('Satellite and broadcasting infrastructure', ['dc']), X('Other telecom', ['dc'])]],
    ['prof', 'Professional and business services', [
      X('Management consulting', ['travel']), X('Legal and accounting', ['travel']), X('Architecture and engineering design', ['travel']), X('Advertising and market research', ['travel']),
      X('Testing, inspection and laboratories', ['solvent', 'fleet']), X('Staffing and facilities support', ['fleet']), X('Research and development', ['solvent', 'refrig']), X('Other professional services', ['travel'])]],
    ['finance', 'Financial services', [
      X('Banks', ['invest']), X('NBFCs and lenders', ['invest']), X('Insurance', ['invest']), X('Asset and fund managers', ['invest']),
      X('Private equity and venture capital', ['invest']), X('Brokerage and exchanges', ['travel']), X('Fintech and payments', ['dc']), X('Other financial services', ['invest'])]],
    ['health', 'Healthcare', [
      X('Hospitals', ['combustion', 'refrig', 'anaesthetic']), X('Clinics and diagnostic centres', ['refrig', 'solvent']), X('Pharmacies and medical retail', ['refrig']),
      X('Elder care and rehabilitation', ['combustion', 'refrig']), X('Other healthcare', ['refrig'])]],
    ['education', 'Education and research', [
      X('Schools', ['fleet', 'combustion']), X('Colleges and universities', ['fleet', 'combustion', 'refrig', 'solvent']), X('Education technology', ['dc']),
      X('Training and coaching', ['travel']), X('Research institutions', ['solvent', 'refrig']), X('Other education', ['fleet'])]],
    ['media', 'Media and entertainment', [
      X('Publishing and printing media', ['solvent', 'packaging']), X('Broadcasting and streaming', ['dc']), X('Film and production', ['travel', 'fleet']), X('Gaming', ['dc']), X('Other media', ['dc'])]],
    ['public', 'Government, non-profit and public bodies', [
      X('Government department or local body', ['fleet', 'combustion', 'refrig']), X('Public sector enterprise', ['fleet', 'combustion', 'refrig']), X('Non-profit or foundation', ['travel']),
      X('Religious or community organisation', ['combustion']), X('International organisation', ['travel']), X('Other public body', ['fleet'])]],
    ['other', 'Something else', [X('Something else', ['refrig', 'fleet'])]]
  ];

  // Activity lists, used where the sub-industry has sector rules attached (CCTS, CBAM) and a few others
  var ACTS = {
    'Textiles and apparel': ['Spinning','Weaving or knitting','Wet processing (dyeing, printing, finishing)','Garment making','Home or technical textiles'],
    'Iron and steel': ['Integrated steel (blast furnace route)','Sponge iron (DRI)','Induction or electric arc furnace melting','Rolling or re-rolling','Wire, pipes, forgings or other processing'],
    'Aluminium and other metals': ['Primary aluminium smelting','Secondary aluminium (recycling)','Rolling, extrusion or casting','Copper, zinc or other metals'],
    'Cement and building materials': ['Clinker production','Cement grinding or blending','Ready-mix concrete','Bricks, tiles or other products'],
    'Chemicals and fertilisers': ['Chlor-alkali','Petrochemicals','Fertilisers','Speciality or fine chemicals','Paints, pigments or agrochemicals'],
    'Pharmaceuticals': ['Active ingredients (API)','Formulations','Research laboratories'],
    'Automotive and engineering': ['Casting or foundry','Forging','Machining or fabrication','Surface treatment or painting','Assembly'],
    'Paper and pulp': ['Pulp mill','Paper or board mill','Converting or packaging'],
    'Dairy': ['Milk collection and chilling','Pasteurisation and packing','Butter, ghee or cheese','Milk powder','Cattle feed'],
    'Food and beverage processing': ['Cooking, drying or baking','Cold storage','Beverage bottling','Packaging'],
    'IT and software services': ['Software development','Own data centre','Business process services'],
    'Oil and gas': ['Refining','Exploration and production','Gas distribution']
  };

  function subsOf(sectorId) { var s = SECTORS.filter(function (x) { return x[0] === sectorId; })[0]; return s ? s[2].map(function (x) { return x[0]; }) : []; }
  function tagsOf(sectorId, sub) {
    var s = SECTORS.filter(function (x) { return x[0] === sectorId; })[0]; if (!s) return [];
    var e = s[2].filter(function (x) { return x[0] === sub; })[0]; return e ? e[1].slice() : [];
  }
  function sectorOptions() { return SECTORS.map(function (s) { return [s[0], s[1]]; }); }
  return { TAGS: TAGS, SECTORS: SECTORS, ACTS: ACTS, subsOf: subsOf, tagsOf: tagsOf, sectorOptions: sectorOptions };
})();
if (typeof module !== 'undefined') module.exports = TAXONOMY;
