/* FriVis reference library: one entry per question.
   w = what it means, f = where to find the answer, n = what to do if you do not have it, o = what each option means.
   Written in plain words. Where a rule or number matters, the Rules step shows its source. */
var REFS = (function () {
  var R = {};
  function r(id, w, f, n, o) { R[id] = { w: w, f: f || '', n: n || '', o: o || null }; }

  /* ---- About ---- */
  r('u_name', 'Your name appears on the report as the person it was prepared for. It is not shared with anyone by FriVis.', 'Your own name.', 'Any name is fine.');
  r('u_role', 'Your role decides nothing in the calculation. It is printed on the report as the first reviewer line.', '', '', {
    'Owner or director': 'You own or run the company.', 'Sustainability or ESG lead': 'You run the sustainability or ESG work.', 'Finance or compliance': 'You handle finance, legal or regulatory filings.',
    'Plant or operations head': 'You run a plant, site or operations.', 'Consultant or auditor': 'You prepare reports for other companies.', 'Student or other': 'You are learning or exploring.' });
  r('u_purpose', 'Why you need the report. It helps FriVis suggest which report fits.', '', '', {
    'A customer or buyer is asking us for data': 'A buyer sent a questionnaire or data request. Common in supply chains.', 'A regulator requires a report': 'A law or an exchange rule requires a filing.',
    'We want to cut energy costs and emissions': 'Savings are the goal. The energy audit report fits.', 'Investors or lenders have asked': 'A bank or investor wants disclosure.', 'We want to start on our own': 'No one has asked. You are starting voluntarily.' });
  r('u_buyer', 'Where the customer who is asking you for data is based. Rules differ by the buyer\'s country.', 'The email or portal message the customer sent.', 'Choose "Not sure". FriVis will then treat the request as possible, not certain.', {
    'An Indian listed company': 'Large Indian listed companies may ask suppliers for data for the value-chain part of their BRSR. Since 2025 that part is voluntary, so requests can still come.', 'A company in the EU': 'EU rules can reach suppliers through their EU customers.', 'A company elsewhere overseas': 'Buyer questionnaires such as CDP supply chain are common.', 'Not sure': 'FriVis treats the request as possible.' });
  r('u_client', 'Choose yes if you work for a consulting or audit firm and the report is for one of your clients. Then answer every question about the client.', '', '');

  /* ---- Company ---- */
  r('c_name', 'The legal name of the company the report is about. It goes on the title page and into the file name.', 'Certificate of incorporation, registration or annual report.', 'Use the trading name.');
  r('c_form', 'The legal structure of the company. It affects which rules apply, such as who must file annual reports.', 'Certificate of incorporation or registration.', 'Choose "Other".', {
    'Private limited company': 'A company whose shares are not offered to the public.', 'Public limited company': 'A company that can offer shares to the public.', 'Limited liability partnership': 'A partnership where partners\' liability is limited.',
    'Partnership firm': 'A partnership under the partnership law of the country.', 'Sole proprietorship': 'One person owns and runs the business.', 'Cooperative society': 'A member-owned society.',
    'Subsidiary of a foreign company': 'A company owned by a company abroad.', 'Branch of a foreign company': 'A foreign company\'s office, not a separate company.', 'Government body or public enterprise': 'Owned by a government.', 'Non-profit or trust': 'A trust, foundation or association.' });
  r('c_country', 'The country where the head office is registered. Rules for India and the EU are built in. For other countries FriVis still produces the GHG and energy reports, and shows which regulations it has not checked.', 'Registration documents.', 'Choose the country of the main office.');
  r('c_state', 'State, province or city of the head office. It is optional and printed on the report.', 'Registration documents.', 'Skip it.');
  r('c_listed', 'Whether the shares trade on a stock exchange. Listing triggers disclosure rules such as India\'s BRSR.', 'Annual report or exchange website.', 'No if you are not sure of a listing.');
  r('c_rank', 'Position by market capitalisation (total value of shares) among listed companies. India\'s BRSR was phased in by rank.', 'The exchange\'s list of companies by market capitalisation, or your company secretary.', 'Choose "Not sure". FriVis will mark BRSR as needing a check.', {
    'Top 150': 'BRSR Core assurance starts with FY 2023-24 under the SEBI circular.', '151 to 250': 'BRSR Core assurance starts with FY 2024-25.', '251 to 500': 'BRSR Core assurance starts with FY 2025-26.', '501 to 1,000': 'BRSR Core assurance starts with FY 2026-27.', 'Outside the top 1,000': 'BRSR is not mandatory.' });
  r('c_fy', 'The date your financial year ends. Monthly tables are ordered from the first month of that year.', 'Annual report. In India it is usually 31 March.', '');
  r('c_turnover', 'Annual revenue in about US dollars. It helps pick which reporting rules and which reporting size applies.', 'Audited accounts. Convert at the year-average rate.', 'Choose the nearest band.');
  r('c_employees', 'Headcount. EU rules protect smaller suppliers: companies with up to 1,000 employees can decline some data requests from EU customers.', 'HR records or the annual report.', 'Choose the nearest band.');
  r('c_eu_hq_big', 'The EU reporting law now covers EU companies with more than 1,000 employees and more than €450 million in net turnover.', 'Audited accounts.', 'Choose "Not sure". FriVis will mark the rule as needing a check.');
  r('c_group', 'Whether the company has subsidiaries or joint ventures. This is the start of deciding the boundary of your inventory.', 'Group structure chart or annual report.', '');
  r('c_boundary', 'The GHG Protocol asks you to choose how to count emissions of entities you do not wholly own, and to keep that choice every year.', 'Ask finance how the accounts consolidate. Operational control is the most common in industry.', 'Choose operational control.', {
    'Equity share': 'Count each entity in proportion to the share you own.', 'Financial control': 'Count 100% of entities you control financially.', 'Operational control': 'Count 100% of entities where you or a subsidiary run the day-to-day operations.' });
  r('c_eu', 'Whether the company has a subsidiary or branch in the EU. This matters for EU reporting rules that reach non-EU groups.', 'Group structure chart.', '');
  r('c_eu_turnover', 'Turnover of that EU subsidiary or branch. The Omnibus rules for non-EU groups use a €200 million threshold.', 'Audited accounts of the EU entity.', 'Choose "Not sure".');
  r('c_eu_group', 'Turnover the whole group makes in the EU. The threshold for non-EU groups is €450 million.', 'Group accounts, split by region.', 'Choose "Not sure".');

  /* ---- Industry ---- */
  r('i_sector', 'The part of the economy the company works in. Each sector opens its own questions. The list follows the usual industrial classifications, grouped for plain use.', 'Look at what brings in most of your revenue.', 'Choose the nearest sector. You can refine it on the next question.');
  r('i_sub', 'The industry that best describes the company inside the sector. It decides which emission sources and rules are flagged.', 'Your registration or tax classification code often names it.', 'Choose "Other" in the sector if nothing matches.');
  r('i_acts', 'The activities the company carries out. Several can apply. They decide process emissions, schemes such as India\'s carbon market and EU carbon border rules.', 'Your plant description or product list.', 'Tick what you know.');
  r('i_srcs', 'Emission sources typical of the industry that do not come from fuel or electricity, such as process or farm emissions. FriVis cannot calculate these yet, but lists what to collect for each.', 'Your process description.', 'Tick "None of these" if nothing fits.');
  r('i_desc', 'One sentence on what the company makes or does. It is printed on the report.', '', '');

  /* ---- Sites and operations ---- */
  r('o_sites', 'A list of your sites: factories, offices, warehouses and so on. For each, say where it is and whether you own or lease it. Leased sites may fall outside your boundary depending on your approach.', 'Property records, lease agreements.', 'List the main ones. You can add more later.');
  r('o_energy', 'The energy sources your sites use. They decide which fuel lines you will be asked for.', 'Utility bills, fuel purchase records.', 'Tick what you know.', {
    'Grid electricity': 'Power bought from the utility.', 'Diesel generator': 'Backup or captive diesel sets.', 'Natural gas': 'Piped or compressed natural gas.', 'LPG': 'Liquefied petroleum gas.', 'Coal': 'Coal for boilers, kilns or furnaces.', 'Biomass': 'Wood, husk, briquettes or similar.', 'Furnace oil': 'Heavy fuel oil.', 'On-site solar': 'Panels on your own site.', 'Purchased steam or heat': 'Steam or heat bought from another party.' });
  r('o_meters', 'How energy use is recorded today. It tells FriVis how detailed the energy audit can be.', 'Ask the maintenance or energy manager.', '', {
    'Utility bills and fuel purchase records only': 'You know totals, not where the energy goes.', 'Meters on main equipment or sections': 'You can see use by area or machine.', 'An energy monitoring system': 'Software collects readings automatically.', 'We do not record it systematically': 'Records are patchy.' });
  r('o_prev', 'Whether you have measured emissions before. If yes, you may have a base year and earlier results.', '', '');
  r('o_refrig', 'Cooling systems leak refrigerant gases, which have a high warming effect. Leaks count as direct (Scope 1) emissions.', 'Maintenance contracts and service invoices.', 'Choose "Not sure". FriVis will ask for refill records.');
  r('o_dg', 'Diesel generators burn fuel on site, which is a direct (Scope 1) emission.', 'Fuel bills for the generator.', '');
  r('o_re', 'Renewable electricity can reduce Scope 2 emissions when reported by the market-based method, but you need proof such as contracts or certificates.', 'Contracts, certificates or green tariff letters.', 'Choose "None of these".', {
    'Rooftop or on-site solar': 'Power from your own panels.', 'Power purchase or open-access contract': 'A contract to buy renewable power directly.', 'Renewable energy certificates or green tariff': 'Certificates bought separately, or a utility\'s green plan.' });
  r('o_tx_boiler', 'The fuels that heat boilers or thermal-oil heaters. Steam is often the biggest fuel use in textiles.', 'Fuel purchase records.', '');
  r('o_tx_etp', 'An effluent treatment plant treats wastewater. It uses electricity and can release methane.', '', '');
  r('o_tx_water', 'Where process water comes from. It matters for water reporting and for pumping energy.', 'Water bills and borewell records.', '');
  r('o_st_scrap', 'Making steel from scrap in electric furnaces uses far less energy than from iron ore.', 'Raw material purchase records.', '');
  r('o_st_captive', 'A captive power plant is a power station on your site. Its fuel is a Scope 1 source.', '', '');
  r('o_al_power', 'Aluminium smelting uses very large amounts of electricity. Where it comes from decides most of the footprint.', 'Power purchase agreements and bills.', '');
  r('o_cm_fuel', 'Fuels that heat the kiln. Cement kilns also release CO2 from limestone. FriVis flags that as an uncalculated process source.', 'Fuel purchase records.', '');
  r('o_cm_whr', 'Waste heat recovery uses hot gas leaving the kiln to make power or heat.', '', '');
  r('o_ch_proc', 'Some chemical reactions release greenhouse gases that do not come from burning fuel. They are called process emissions.', 'Process engineers and plant design documents.', 'Choose "Not sure".');
  r('o_ch_etp', 'An effluent treatment plant treats wastewater. It uses electricity and can release methane.', '', '');
  r('o_ph_solv', 'Burning or releasing solvents causes emissions.', 'Solvent purchase and disposal records.', '');
  r('o_ph_hvac', 'Clean rooms need heavy air handling. If it dominates electricity use, it is the first place for energy savings.', 'Electricity sub-meter data or an engineer\'s estimate.', '');
  r('o_au_melt', 'Melting metal uses energy. Induction furnaces use electricity; cupolas and fuel-fired furnaces burn fuel.', '', '');
  r('o_au_paint', 'Painting and coating lines use ovens, solvents and air handling.', '', '');
  r('o_au_oem', 'Large vehicle makers often ask their suppliers for emissions data and targets.', '', '');
  r('o_pp_fuel', 'Fuels for steam boilers. Paper mills use a lot of steam.', 'Fuel purchase records.', '');
  r('o_pp_liquor', 'Pulp mills burn black liquor to recover chemicals and make energy. Its CO2 from biomass is reported separately from fossil CO2.', '', 'Choose "Not sure".');
  r('o_dy_cold', 'The refrigerant in your cold chain. Leaks are Scope 1 emissions, and gases differ by orders of magnitude in warming effect.', 'Equipment nameplates and service invoices.', 'Choose "Not sure".');
  r('o_dy_boiler', 'Fuels for dairy boilers.', 'Fuel purchase records.', '');
  r('o_dy_farms', 'Animals and farms give off methane and nitrous oxide. FriVis flags these as not yet calculated.', '', '');
  r('o_it_dc', 'Data centres use lots of electricity and cooling.', '', '');
  r('o_it_cloud', 'Cloud providers publish emissions for your usage in their customer dashboards. Those figures go into Scope 3.', 'Provider\'s carbon reporting tool.', '');
  r('o_it_travel', 'Business travel is often the largest Scope 3 category for software firms.', 'Travel agent or expense reports.', '');
  r('o_fin_book', 'A lending, investment or insurance portfolio produces financed emissions, which is Scope 3 category 15.', '', '');
  r('o_hs_beds', 'Hospitals with in-patient beds run around the clock, use heavy cooling, and often burn fuel for steam.', '', '');
  r('o_cn_sites', 'Heavy equipment and temporary power on sites burn diesel.', 'Site fuel logs.', '');
  r('o_ag_area', 'Farmland has emissions from soil, fertiliser and animals. FriVis flags them as not yet calculated.', '', '');
  r('o_mn_type', 'How the mine is worked decides which machinery and fuels dominate.', '', '');
  r('o_tr_mode', 'The vehicles you operate. Their fuel is a Scope 1 source.', 'Fleet register.', '');
  r('o_pu_owner', 'The kind of public body. It decides which reporting duties apply.', '', '');
  r('o_dc', 'India\'s Energy Conservation Act lets the government name large energy users as "designated consumers". They must appoint an energy manager and get energy audits by accredited auditors.', 'Notifications under the Act, or your energy manager.', 'Choose "Not sure". FriVis will mark the rule as needing a check.', {
    'Yes': 'You are on the notified list.', 'No': 'You are not on the list.', 'Not sure': 'Ask your energy manager or check the government list.' });
  r('o_ccts', 'India\'s Carbon Credit Trading Scheme sets emission intensity targets for named plants in certain sectors.', 'The government notification for your sector.', 'Choose "Not sure".');
  r('o_eu_sales', 'Whether goods you make reach EU customers, directly or through traders. The EU carbon border rule applies to the EU importer, who will ask you for data.', 'Sales ledger by destination.', '');
  r('o_cbam_import', 'Whether you import goods into the EU from outside the EU. EU importers carry the obligation under the carbon border rule.', 'Customs records.', '');
  r('o_cbam_goods', 'The goods covered by the EU carbon border rule: cement, iron and steel, aluminium, fertilisers, electricity and hydrogen. Some goods made from steel or aluminium are also covered, so check customs codes.', 'Customs codes (CN or HS numbers) on invoices.', 'Choose "Not sure of the product codes".');

  /* ---- Goal ---- */
  r('g_report', 'The report to generate. Each option shows whether it applies to you. Each can be downloaded as a PDF.', '', '', {
    'GHG emissions inventory (Scope 1 and 2)': 'Your direct emissions and purchased-energy emissions for the year. The base for every other report.',
    'Scope 3 value-chain screening and estimate': 'All 15 value-chain categories: what is relevant, what can be estimated, what to collect.',
    'Energy audit report': 'Where energy goes, monthly pattern, cost, and energy conservation measures with payback.',
    'BRSR and BRSR Core readiness': 'How ready you are for the Indian listed-company sustainability report.',
    'Carbon market and energy scheme screening': 'Whether India\'s carbon market or the energy audit rules cover you.',
    'EU carbon border (CBAM) data pack': 'The plant-level data EU buyers will ask for, or what an importer must do.',
    'EU requirements (CSRD and VSME)': 'Whether EU reporting rules reach you and what to prepare.',
    'ESG master report': 'One document combining the parts you choose.' });
  r('g_period', 'The 12 months the report covers. All your quantities must be for this period.', '', 'Choose "Another 12-month period" and note the dates.');
  r('g_audience', 'Who reads the report. It changes what the report should stress, and is printed on it.', '', '');
  r('g_deadline', 'When you need the report. It is printed so reviewers know the urgency.', '', '');

  /* ---- Details ---- */
  r('r_master', 'Choose the parts to combine into one document. Shared sections such as sources and evidence are not repeated.', '', '');
  r('r_ar', 'The IPCC publishes "warming potentials" that convert each gas to CO2 equivalents. Later reports update the values. Some rules or buyers require a specific report.', 'Your regulator\'s or buyer\'s guidance. Where silent, the GHG Protocol recommends the latest.', 'Choose AR6.', {
    'AR6 (2021)': 'The latest IPCC assessment report.', 'AR5 (2014)': 'Used by some national inventories.', 'AR4 (2007)': 'Used by some older rules.' });
  r('r_re_buy', 'If you buy renewable electricity with contracts or certificates, the GHG Protocol asks you to report Scope 2 two ways: location-based and market-based.', 'Contracts and certificate records.', '');
  r('r_base', 'The base year is the year you compare later years to. It should be a year with reliable data.', '', 'Choose "Not decided yet".', {
    'This reporting year (first inventory)': 'The first year of your inventory is also the base year.', 'An earlier year with reliable data': 'Use an earlier year if you have complete records for it.' });
  r('r_br_why', 'Why you need BRSR information. It sets the tone of the readiness report.', '', '');
  r('r_br_prev', 'Whether the company has already filed a BRSR. If yes, the report builds on earlier answers.', '', '');
  r('r_br_core', 'BRSR Core is a set of nine measures in the BRSR that need assessment or assurance. Tick what you already have data for.', 'The BRSR Core format published by SEBI (listed in the Rules step sources).', 'Tick "None yet".', {
    'Greenhouse gas footprint': 'Scope 1 and 2 emissions and intensity.', 'Water footprint': 'Water withdrawn, consumed and discharged.', 'Energy footprint': 'Energy used and share from renewables.', 'Embracing circularity (waste)': 'Waste generated and how it is handled.',
    'Employee wellbeing and safety': 'Safety incidents, benefits and wellbeing measures.', 'Gender diversity': 'Gender mix and pay measures.', 'Inclusive development': 'Procurement from small and local producers and community spending.', 'Fairness to customers and suppliers': 'Complaints and payment practices.', 'Openness of business': 'Share of purchases and sales with related parties.' });
  r('r_br_prov', 'Whether an assurance or assessment provider has been appointed for BRSR Core.', '', '');
  r('r_cc_base', 'India\'s carbon market sets targets from a baseline year using your production and emissions in FY 2023-24.', 'Plant production and energy records for that year.', 'Choose "Partly" or "No". FriVis will list what to collect.');
  r('r_cc_mon', 'Targets in the carbon market are set per tonne of product, so tracking intensity is the first step.', '', '');
  r('r_cc_off', 'Voluntary credits come from projects that reduce emissions beyond what is required.', '', '');
  r('r_cb_route', 'How you make the goods changes the emissions per tonne. Examples: blast furnace or electric furnace for steel.', 'Plant process description.', '');
  r('r_cb_data', 'EU importers will want plant-level actual emissions to avoid default values that may be higher.', 'Monitoring records.', '');
  r('r_cb_ver', 'From 2026, actual values in the EU declaration must be verified by an accredited verifier.', 'Verifier reports.', '');
  r('r_cb_prec', 'Precursors are inputs that carry emissions already, such as pig iron, clinker or alumina. Their embedded emissions must be added.', 'Purchase records and supplier data.', '');
  r('r_cb_buyers', 'The EU buyers or suppliers involved. Optional, printed on the data pack.', '', '');
  r('r_en_goal', 'The reason for the audit. It changes which measures the report puts first.', '', '', {
    'Cut energy cost': 'Rank measures by payback.', 'Cut emissions': 'Show tonnes of CO2e saved for each measure.', 'Meet a legal audit requirement': 'Show how the report supports an audit by an accredited auditor.', 'Support a loan or subsidy application': 'Show cost, saving and payback for each measure.' });
  r('r_en_loads', 'The equipment that uses most of your energy. FriVis suggests energy conservation measures for each. Tick everything that applies.', 'The maintenance team or the single-line diagram.', 'Tick "Other".', {
    'Motors and pumps': 'Electric motors driving pumps, fans, conveyors.', 'Compressed air': 'Air compressors and distribution.', 'Boilers and steam': 'Steam boilers and steam distribution.', 'Furnaces or kilns': 'High-temperature fuel-fired equipment.',
    'Cooling and air conditioning': 'Chillers, ACs, cold rooms.', 'Lighting': 'All lighting.', 'Servers and IT equipment': 'Computers and data equipment.', 'Process machinery': 'Production machines specific to your industry.' });
  r('r_en_prev', 'Whether an energy audit has been done before. Earlier recommendations should be checked first.', 'Previous audit report.', '');
  r('r_en_currency', 'The currency of your energy bills. It is printed with all cost figures.', 'Utility bills.', '');
  r('r_cs_ask', 'Whether a customer has sent you a sustainability questionnaire. If yes, FriVis can map your answers to it.', '', '');
  r('r_cs_req', 'What the customer asks for.', 'The questionnaire.', 'Tick "Not sure".');

  /* ---- Data ---- */
  r('d_prod_qty', 'What you produce or deliver in the year. FriVis divides emissions by it to show intensity (per tonne, per unit). Optional.', 'Production records.', 'Skip it.');
  r('d_fuels_have', 'Fuel burned on site is a Scope 1 source. Quantities (litres, kg, cubic metres) are best; spend only works if you give the price.', 'Fuel purchase invoices, fuel-card statements, tank logs.', 'Choose "No records yet". FriVis then uses the fuel typed into your plant map, or your own estimate, and marks it as an estimate. If neither exists, Scope 1 from fuel is listed as left out.', {
    'Yes, I know the quantities': 'Best data. Gives the most accurate result.', 'I know only the amount spent': 'FriVis asks for the price per unit and works out quantity. It is marked as an estimate.', 'No records yet': 'Plant-map fuel or your own estimate is used and marked as an estimate. Otherwise Scope 1 from fuel is a gap.', 'We burn no fuel': 'Scope 1 from fuel is zero.' });
  r('d_fuels', 'One line per fuel and use. Use "stationary" for boilers, furnaces and generators; "mobile" for vehicles.', 'Fuel invoices.', 'Remove lines you cannot fill.');
  r('d_elec_have', 'Electricity bought is Scope 2. Bills show units (kWh) every month.', 'Utility bills.', 'Choose "No records yet". FriVis then estimates Scope 2 from your plant map, or from your own estimate, and marks it as an estimate.', {
    'Yes, I know the units used': 'Best data.', 'I know only the amount paid': 'FriVis asks for the average price per unit.', 'No records yet': 'Scope 2 is estimated from the plant map or your own estimate and marked as an estimate. With neither, it is a gap.', 'We buy no electricity': 'Scope 2 is zero.' });
  r('d_elec', 'One line per site or meter with units used in the year. 1 MWh = 1,000 kWh.', 'Utility bills.', '');
  r('d_ef', 'A grid emission factor converts electricity to CO2. FriVis has a sourced factor for India for some years and a world average for screening. For a proper report, enter your national factor and its source.', 'National grid operator or energy ministry publications.', 'Leave empty. Outside India, FriVis uses the 2025 world average (Ember) and marks it as a screening value. Inside India, it uses the CEA value for the year, or the nearest year marked as a screening value.');
  r('d_ef_src', 'The name and year of the source of the factor, so a reviewer can check it.', '', '');
  r('d_re', 'Renewable electricity bought with contracts or certificates. Used only for market-based Scope 2.', 'Contracts and certificates.', '');
  r('d_refrig_have', 'Refrigerant refills approximate leaks. Ask the service contractor.', 'Service invoices.', '');
  r('r_refrig_qty', 'Kilograms of each gas refilled in the year.', 'Service invoices.', 'Leave empty.');
  r('r_refrig_other', 'Refrigerants for which FriVis has no usable warming potential. The report lists them as not calculated.', 'Equipment nameplates.', '', {
    'R-22 or another ozone-depleting refrigerant (HCFC)': 'Old gases being phased out.', 'Hydrocarbon refrigerant (propane R-290, isobutane R-600a)': 'Low-warming natural refrigerants.', 'CO2 (R-744) or ammonia (R-717)': 'Natural refrigerants.' });
  r('e_months', 'Electricity used and paid each month. The audit uses it for the seasonal pattern and the average price.', 'The 12 monthly bills.', 'Fill only the months you have. You can also read a bill photo with Claude below.');
  r('e_rate', 'The yearly return you require on money spent. Used for net present value. Use your cost of borrowing if unsure.', 'Finance team.', 'Leave empty.');
  r('e_measures', 'Energy conservation measures you want to test. For each give cost, kWh saved per year, price per kWh and life. FriVis returns payback, net present value and rate of return. Use the calculators below to work out kWh saved from equipment data.', 'The audit, supplier quotes.', '');
  r('e_ecm', 'Calculators that turn equipment data into kWh saved. They use physical formulas. Check the inputs with your engineer before relying on the result.', 'Equipment nameplates and meter readings.', '');

  /* ---- Scope 3 ---- */
  var C = {
    1: ['Goods and services you buy: raw materials, packaging, services. Often the largest category.', 'Purchase ledger, supplier invoices, supplier emission statements.'],
    2: ['Capital goods you buy: machinery, buildings, vehicles. Count them in the year bought.', 'Fixed asset register.'],
    3: ['Fuel and energy upstream of what you burn or buy: extraction, refining, transmission losses. Not in Scope 1 or 2.', 'Same fuel and electricity records as Scope 1 and 2.'],
    4: ['Transport of what you buy, and any transport you pay for that is not in your own fleet.', 'Freight invoices with tonnes and distance.'],
    5: ['Waste from your operations, treated by others: landfill, recycling, incineration.', 'Waste manifests and contractor reports.'],
    6: ['Travel by employees for business in vehicles you do not own: flights, trains, taxis, hotels.', 'Travel agent or expense system.'],
    7: ['Employees travelling between home and work in vehicles you do not own.', 'HR survey or address data.'],
    8: ['Assets you lease from others and use, if not already in Scope 1 and 2.', 'Lease agreements.'],
    9: ['Transport and storage of sold products after they leave you, when you do not pay for it.', 'Sales data and distributor information.'],
    10: ['Processing of your intermediate products by others.', 'Customer information.'],
    11: ['Emissions when customers use your products, for example the fuel a vehicle burns over its life.', 'Product specifications, usage assumptions.'],
    12: ['What happens to your products when customers dispose of them.', 'Product weights and typical disposal routes.'],
    13: ['Assets you own and lease to others, if not in Scope 1 and 2.', 'Lease agreements.'],
    14: ['Emissions of your franchisees.', 'Franchisee data.'],
    15: ['Emissions of the companies and projects you invest in or lend to. Mainly for banks, funds and insurers.', 'Portfolio records and investee reports.']
  };
  Object.keys(C).forEach(function (n) {
    var d = C[n];
    r('s3_c' + n + '_fig', 'Category ' + n + ': ' + d[0] + ' Enter the tonnes CO2e you hold from suppliers or your own calculation, with the source and year.', d[1], 'Choose "No data yet" for this category on the matrix. FriVis will list what to collect.');
    r('s3_c' + n + '_act', 'Category ' + n + ': ' + d[0] + ' Enter activity data (quantities, distances, weights). Categories 4, 5, 6, 7, 9 and 12 use sourced EPA factors. In the others you give a factor with its source (average-data method), or the energy used, or the process or product-use quantities the category asks for.', d[1], 'Use the "figures" route, the spend route where offered, or "No data yet".');
    r('s3_c' + n + '_spend', 'Category ' + n + ': ' + d[0] + ' Enter the amount spent on each kind of purchase. FriVis multiplies by a US EPA supply-chain factor (kg CO2e per 2022 US dollar). This is the lowest-accuracy method: it assumes your suppliers look like the average US supplier.', 'Purchase ledger or expense system, split by type of purchase.', 'Use "No data yet", or the figures route if suppliers give you emissions data.');
  });
  r('s3_matrix', 'For each of the 15 Scope 3 categories, say what you have. "Figures" means you hold tonnes CO2e. "Activity" means distances, weights or quantities. "Spend" means only money amounts: FriVis turns spend into a rough estimate using US EPA supply-chain factors for 94 industries (2022 US dollars). It is the least accurate method.', 'Procurement and finance teams.', 'Mark every category you cannot fill as "No data yet" (the button below does it in one click).', {
    'I have emissions figures (from suppliers or my own calculation)': 'Enter tonnes CO2e with source and year.', 'I have activity data (distance, weight, quantities)': 'FriVis calculates where a sourced factor exists (categories 4, 5, 6, 7, 9, 12 from sourced factors; the others from your factor or energy use).', 'I have only the amount spent': 'Calculated as a rough spend-based estimate. You give the exchange value to 2022 US dollars.', 'No data yet': 'Listed as a gap with what to collect.', 'Not relevant to us': 'Excluded. Say why in the report notes.' });

  /* ---- Evidence and plan ---- */
  r('ev', 'The documents behind your numbers. Mark what you have. Uploads are optional and are kept with the page for its owner. FriVis lists the file names in the report but does not read the contents.', 'Your files.', 'Mark "Do not have". The report will list it as a gap.');
  r('p_xref', 'A short map from your results to other frameworks, so one dataset answers several requests.', '', '', {
    'BRSR Core': 'India\'s listed-company sustainability measures.', 'GRI Standards': 'A voluntary reporting framework.', 'ISSB IFRS S2': 'An international climate disclosure standard.', 'No mapping': 'Skip.' });
  r('r_fw', 'A framework is a set of rules or a questionnaire that a buyer, investor, bank or regulator uses. FriVis checks your answers against what each framework asks for and shows what you already have, what is missing, and what FriVis cannot produce. This is a readiness check. It is not a filing and it does not make you compliant.', 'Your buyer questionnaire, your investor or bank letter, or the regulator notice.', 'If nobody has named a framework, leave this empty. You can still produce the other reports.');
  r('cb_lines', 'One line per product made at one installation, with the emissions that belong to that product. FriVis divides by tonnes produced to give a per-tonne figure. The official EU method uses a functional unit, so this figure must be converted before it is submitted.', 'Production records for tonnes made and exported, fuel and electricity logs for the installation, and your supplier or plant records for precursor materials.', 'Leave it empty if you only need the totals. Without product lines, FriVis cannot give a per-product figure and will say so.');
  r('p_reviewer', 'Who will review the draft. Printed on the approval trail.', '', '');
  r('p_ack', 'FriVis generates a draft from your answers. A person must review it before anyone relies on it.', '', '');
  var MODX = typeof MODS !== 'undefined' ? MODS : (typeof require !== 'undefined' ? require('./mods.js') : null);
  if (MODX) Object.keys(MODX.REFS_ADD).forEach(function (k) { R[k] = MODX.REFS_ADD[k]; });
  return R;
})();
if (typeof module !== 'undefined') module.exports = REFS;
