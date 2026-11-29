/* FriVis emission factor library. Every value below was read from the source named in `src`; none is invented.
   Read on 25 Nov 2026. Where a value rests on one source only, or sources disagree, its status says so.
   US EPA tables were read through a page-reading tool, so each is "single source": one document, spot-checked
   against a second page for natural gas (53.06 kg CO2/mmBtu) and diesel (10.21 kg CO2/gallon). */
var FACTORS = (function () {
  var SRC = {
    EPA25: { short: 'US EPA Emission Factors Hub 2025', name: 'US EPA, GHG Emission Factors Hub, January 2025 (Tables 1, 2, 8, 9, 10, 12)', url: 'https://www.epa.gov/climateleadership/ghg-emission-factors-hub', tier: 'Government (US)', note: 'US factors. Used worldwide as defaults, so local fuel quality, grids and waste systems can differ.' },
    CEA22: { short: 'CEA CO2 Baseline Database v22.0', name: 'Central Electricity Authority, CO2 Baseline Database for the Indian Power Sector, Version 22.0 (FY 2025-26)', url: 'https://cea.nic.in/api/cdm-report-version/view-pdf/en/82', tier: 'Government of India', note: 'Read through a search excerpt of the CEA document, since the page itself could not be fetched. CO2 only.' },
    ZC: { short: 'zerocarbon.org.in', name: 'Zero Carbon, India grid emission factor (secondary reading of CEA)', url: 'https://zerocarbon.org.in/india-grid-emission-factor', tier: 'Commentary' },
    EMBER26: { short: 'Ember Global Electricity Review 2026', name: 'Ember, Global Electricity Review 2026 (world average generation intensity for 2025: 458 gCO2e per kWh)', url: 'https://ember-energy.org/latest-insights/global-electricity-review-2026/major-countries-and-regions', tier: 'Independent research body (read 26 Nov 2026; same figure in press reports of the review)' },
    CN: { short: 'carbonneeti.com', name: 'CarbonNeeti, CEA grid emission factors explained (secondary reading of CEA)', url: 'https://carbonneeti.com/blog/cea-grid-emission-factors-explained', tier: 'Commentary' }
  };

  /* unit constants (exact definitions) */
  var U = { L_PER_GAL: 3.785411784, T_PER_SHORTTON: 0.90718474, M3_PER_SCF: 0.028316846592, GJ_PER_MMBTU: 1.055056, KM_PER_MILE: 1.609344 };

  /* hc = heat content in mmBtu per basis unit (short ton, gallon or scf); co2 kg/mmBtu; ch4, n2o g/mmBtu */
  var FUELS = [
    { id: 'natgas', name: 'Natural gas', cls: 'gas', hc: 0.001026, co2: 53.06, ch4: 1.0, n2o: 0.10 },
    { id: 'bfg', name: 'Blast furnace gas', cls: 'gas', hc: 0.000092, co2: 274.32, ch4: 0.022, n2o: 0.10 },
    { id: 'cog', name: 'Coke oven gas', cls: 'gas', hc: 0.000599, co2: 46.85, ch4: 0.48, n2o: 0.10 },
    { id: 'fuelgas', name: 'Refinery or process fuel gas', cls: 'gas', hc: 0.001388, co2: 59.00, ch4: 3.0, n2o: 0.60 },
    { id: 'biogas', name: 'Biogas (biomass gases)', cls: 'gas', hc: 0.000655, co2: 52.07, ch4: 3.2, n2o: 0.63, bio: true },
    { id: 'diesel', name: 'Diesel (EPA: distillate fuel oil No. 2)', cls: 'liquid', hc: 0.138, co2: 73.96, ch4: 3.0, n2o: 0.60 },
    { id: 'dist1', name: 'Light distillate (EPA: distillate fuel oil No. 1)', cls: 'liquid', hc: 0.139, co2: 73.25, ch4: 3.0, n2o: 0.60 },
    { id: 'gasoline', name: 'Petrol or gasoline (EPA: motor gasoline)', cls: 'liquid', hc: 0.125, co2: 70.22, ch4: 3.0, n2o: 0.60 },
    { id: 'kerosene', name: 'Kerosene', cls: 'liquid', hc: 0.135, co2: 75.20, ch4: 3.0, n2o: 0.60 },
    { id: 'jet', name: 'Jet fuel (kerosene type)', cls: 'liquid', hc: 0.135, co2: 72.22, ch4: 3.0, n2o: 0.60 },
    { id: 'avgas', name: 'Aviation gasoline', cls: 'liquid', hc: 0.120, co2: 69.25, ch4: 3.0, n2o: 0.60 },
    { id: 'lpg', name: 'LPG, in litres (EPA: liquefied petroleum gases)', cls: 'liquid', hc: 0.092, co2: 61.71, ch4: 3.0, n2o: 0.60 },
    { id: 'fo6', name: 'Furnace oil or heavy fuel oil (EPA: residual fuel oil No. 6, used as the closest match)', cls: 'liquid', hc: 0.150, co2: 75.10, ch4: 3.0, n2o: 0.60 },
    { id: 'fo5', name: 'Residual fuel oil No. 5', cls: 'liquid', hc: 0.140, co2: 72.93, ch4: 3.0, n2o: 0.60 },
    { id: 'naphtha', name: 'Naphtha', cls: 'liquid', hc: 0.125, co2: 68.02, ch4: 3.0, n2o: 0.60 },
    { id: 'crude', name: 'Crude oil', cls: 'liquid', hc: 0.138, co2: 74.54, ch4: 3.0, n2o: 0.60 },
    { id: 'biodiesel', name: 'Biodiesel (100%)', cls: 'liquid', hc: 0.128, co2: 73.84, ch4: 1.1, n2o: 0.11, bio: true },
    { id: 'ethanol', name: 'Ethanol (100%)', cls: 'liquid', hc: 0.084, co2: 68.44, ch4: 1.1, n2o: 0.11, bio: true },
    { id: 'vegoil', name: 'Vegetable oil', cls: 'liquid', hc: 0.120, co2: 81.55, ch4: 1.1, n2o: 0.11, bio: true },
    { id: 'anthracite', name: 'Anthracite coal', cls: 'solid', hc: 25.09, co2: 103.69, ch4: 11, n2o: 1.6 },
    { id: 'bituminous', name: 'Bituminous coal', cls: 'solid', hc: 24.93, co2: 93.28, ch4: 11, n2o: 1.6 },
    { id: 'subbit', name: 'Sub-bituminous coal', cls: 'solid', hc: 17.25, co2: 97.17, ch4: 11, n2o: 1.6 },
    { id: 'lignite', name: 'Lignite', cls: 'solid', hc: 14.21, co2: 97.72, ch4: 11, n2o: 1.6 },
    { id: 'coal_ind', name: 'Coal, mixed (industrial sector)', cls: 'solid', hc: 22.35, co2: 94.67, ch4: 11, n2o: 1.6 },
    { id: 'coal_coking', name: 'Coal, mixed (industrial coking)', cls: 'solid', hc: 26.28, co2: 93.90, ch4: 11, n2o: 1.6 },
    { id: 'coke', name: 'Coal coke', cls: 'solid', hc: 24.80, co2: 113.67, ch4: 11, n2o: 1.6 },
    { id: 'petcoke', name: 'Petroleum coke', cls: 'solid', hc: 30.00, co2: 102.41, ch4: 32, n2o: 4.2 },
    { id: 'wood', name: 'Wood and wood residues', cls: 'solid', hc: 17.48, co2: 93.80, ch4: 7.2, n2o: 3.6, bio: true },
    { id: 'agri', name: 'Agricultural residues (husk, bagasse, straw and similar)', cls: 'solid', hc: 8.25, co2: 118.17, ch4: 32, n2o: 4.2, bio: true }
  ];
  var UNITS = { solid: [['tonne', 'tonnes', 1 / U.T_PER_SHORTTON], ['kg', 'kg', 1 / (1000 * U.T_PER_SHORTTON)]], liquid: [['litre', 'litres', 1 / U.L_PER_GAL], ['kl', 'kilolitres', 1000 / U.L_PER_GAL]], gas: [['m3', 'cubic metres', 1 / U.M3_PER_SCF], ['km3', 'thousand cubic metres', 1000 / U.M3_PER_SCF]] };
  /* UNITS entry: [id, label, multiplier to the basis unit (short ton, gallon, scf)] */

  /* refrigerants: single gases map to the GWP library; blends are mass shares of single gases (EPA Table 12 compositions,
     kept only where EPA's published blend GWP is reproduced by the shares and AR5 values) */
  var REFRIG = [
    { id: 'hfc134a', label: 'HFC-134a (R-134a)', comp: [['hfc134a', 1]] },
    { id: 'hfc32', label: 'HFC-32 (R-32)', comp: [['hfc32', 1]] },
    { id: 'hfc125', label: 'HFC-125 (R-125)', comp: [['hfc125', 1]] },
    { id: 'hfc143a', label: 'HFC-143a (R-143a)', comp: [['hfc143a', 1]] },
    { id: 'hfc152a', label: 'HFC-152a (R-152a)', comp: [['hfc152a', 1]] },
    { id: 'r410a', label: 'R-410A (50% HFC-32, 50% HFC-125)', comp: [['hfc32', 0.5], ['hfc125', 0.5]], epa: 1924 },
    { id: 'r410b', label: 'R-410B (45% HFC-32, 55% HFC-125)', comp: [['hfc32', 0.45], ['hfc125', 0.55]], epa: 2048 },
    { id: 'r404a', label: 'R-404A (44% HFC-125, 4% HFC-134a, 52% HFC-143a)', comp: [['hfc125', 0.44], ['hfc134a', 0.04], ['hfc143a', 0.52]], epa: 3943 },
    { id: 'r507a', label: 'R-507A (50% HFC-125, 50% HFC-143a)', comp: [['hfc125', 0.5], ['hfc143a', 0.5]], epa: 3985 },
    { id: 'r407a', label: 'R-407A (20% HFC-32, 40% HFC-125, 40% HFC-134a)', comp: [['hfc32', 0.2], ['hfc125', 0.4], ['hfc134a', 0.4]], epa: 1923 },
    { id: 'r407b', label: 'R-407B (10% HFC-32, 70% HFC-125, 20% HFC-134a)', comp: [['hfc32', 0.1], ['hfc125', 0.7], ['hfc134a', 0.2]], epa: 2547 },
    { id: 'r407c', label: 'R-407C (23% HFC-32, 25% HFC-125, 52% HFC-134a)', comp: [['hfc32', 0.23], ['hfc125', 0.25], ['hfc134a', 0.52]], epa: 1624 },
    { id: 'r407d', label: 'R-407D (15% HFC-32, 15% HFC-125, 70% HFC-134a)', comp: [['hfc32', 0.15], ['hfc125', 0.15], ['hfc134a', 0.7]], epa: 1487 },
    { id: 'sf6', label: 'SF6 (electrical switchgear)', comp: [['sf6', 1]] }
  ];
  var REFRIG_OTHER = [['r22', 'R-22 or another ozone-depleting refrigerant (HCFC)'], ['hc', 'Hydrocarbon refrigerant (propane R-290, isobutane R-600a)'], ['co2nh3', 'CO2 (R-744) or ammonia (R-717)'], ['unsure', 'Not sure']];

  /* Scope 3 activity factors, EPA Hub 2025. per-unit values as printed. CO2 kg, CH4 g, N2O g. */
  var TRAVEL = [ /* per passenger-mile or vehicle-mile as printed; unit 'pm' passenger-mile, 'vm' vehicle-mile */
    { id: 'air_short', name: 'Air, short haul (under 300 miles, about 483 km)', unit: 'pm', co2: 0.207, ch4: 0.0064, n2o: 0.0066 },
    { id: 'air_med', name: 'Air, medium haul (300 to under 2,300 miles, about 483 to 3,701 km)', unit: 'pm', co2: 0.129, ch4: 0.0006, n2o: 0.0041 },
    { id: 'air_long', name: 'Air, long haul (2,300 miles or more, about 3,701 km or more)', unit: 'pm', co2: 0.163, ch4: 0.0006, n2o: 0.0052 },
    { id: 'rail_ic', name: 'Intercity rail (US national average)', unit: 'pm', co2: 0.096, ch4: 0.0080, n2o: 0.0020 },
    { id: 'rail_commuter', name: 'Commuter rail', unit: 'pm', co2: 0.133, ch4: 0.0105, n2o: 0.0026 },
    { id: 'rail_transit', name: 'Metro, tram or transit rail', unit: 'pm', co2: 0.093, ch4: 0.0075, n2o: 0.0010 },
    { id: 'bus', name: 'Bus', unit: 'pm', co2: 0.066, ch4: 0.0046, n2o: 0.0019 },
    { id: 'car', name: 'Passenger car (per vehicle-km, not per person)', unit: 'vm', co2: 0.297, ch4: 0.0059, n2o: 0.0053 },
    { id: 'lightvan', name: 'Light-duty truck, SUV or van (per vehicle-km)', unit: 'vm', co2: 0.394, ch4: 0.0109, n2o: 0.0088 },
    { id: 'moto', name: 'Motorcycle (per vehicle-km)', unit: 'vm', co2: 0.368, ch4: 0.0888, n2o: 0.0188 }
  ];
  var FREIGHT = [ /* per short ton-mile */
    { id: 'truck', name: 'Road: medium and heavy truck', co2: 0.186, ch4: 0.0016, n2o: 0.0054 },
    { id: 'rail', name: 'Rail', co2: 0.021, ch4: 0.0016, n2o: 0.0005 },
    { id: 'water', name: 'Ship or barge', co2: 0.077, ch4: 0.0310, n2o: 0.0020 },
    { id: 'air', name: 'Air freight', co2: 1.086, ch4: 0, n2o: 0.0334 }
  ];
  /* waste: tCO2e per short ton, by disposal route. null = not available in the source */
  var WASTE_ROUTES = [['recycled', 'Recycled'], ['landfilled', 'Landfilled'], ['combusted', 'Burned (incineration)'], ['composted', 'Composted'], ['ad_dry', 'Anaerobic digestion (dry)'], ['ad_wet', 'Anaerobic digestion (wet)']];
  var N = null;
  var WASTE = [
    ['Aluminium cans', .06, .02, .01, N, N, N], ['Aluminium ingot', .04, .02, .01, N, N, N], ['Steel cans', .32, .02, .01, N, N, N], ['Copper wire', .18, .02, .01, N, N, N], ['Glass', .05, .02, .01, N, N, N],
    ['HDPE plastic', .21, .02, 2.80, N, N, N], ['LDPE plastic', N, .02, 2.80, N, N, N], ['PET plastic', .23, .02, 2.05, N, N, N], ['LLDPE plastic', N, .02, 2.80, N, N, N], ['PP plastic', .20, .02, 2.80, N, N, N], ['PS plastic', N, .02, 3.02, N, N, N], ['PVC plastic', N, .02, 1.26, N, N, N], ['PLA plastic', N, .02, .01, .13, N, N],
    ['Corrugated containers', .11, 1.00, .05, N, N, N], ['Magazines and mailers', .02, .46, .05, N, N, N], ['Newspaper', .02, .39, .05, N, N, N], ['Office paper', .02, 1.41, .05, N, N, N], ['Mixed paper (general)', .07, .89, .05, N, N, N], ['Mixed paper (offices)', .03, .84, .05, N, N, N],
    ['Dimensional lumber', N, .17, .05, N, N, N], ['Medium-density fibreboard', N, .07, .05, N, N, N],
    ['Food waste (non-meat)', N, .67, .05, .11, .14, .11], ['Food waste (meat only)', N, .69, .05, .11, .14, .11], ['Food waste (mixed)', N, .68, .05, .11, N, N], ['Fruits and vegetables', N, .28, .05, .11, .14, .11], ['Dairy products', N, .72, .05, .11, .14, .11], ['Grains', N, 2.06, .05, .11, .14, .11], ['Bread', N, 1.49, .05, .11, .14, .11],
    ['Yard trimmings', N, .36, .05, .14, .11, N], ['Mixed organics', N, .54, .05, .13, N, N],
    ['Mixed metals', .23, .02, .01, N, N, N], ['Mixed plastics', .22, .02, 2.34, N, N, N], ['Mixed recyclables', .09, .75, .11, N, N, N], ['Mixed municipal solid waste', N, .58, .43, N, N, N],
    ['Carpet', N, .02, 1.68, N, N, N], ['Mixed electronics', .02, .02, .96, N, N, N], ['Tires', .10, .02, 2.21, N, N, N],
    ['Clay bricks', N, .02, N, N, N, N], ['Concrete', .01, .02, N, N, N, N], ['Fly ash', .01, .02, N, N, N, N], ['Asphalt concrete', .004, .02, N, N, N, N], ['Drywall', N, .02, N, N, N, N], ['Fiberglass insulation', .05, .02, N, N, N, N], ['Structural steel', .04, .02, N, N, N, N]
  ];

  /* grid electricity: tCO2 per MWh (CO2 only), India weighted average. `by` = fiscal-year start year */
  var GRID_IN = {
    2025: { v: 0.675, status: 'verified', label: 'FY 2025-26', src: ['CEA22', 'ZC', 'CN'], note: 'CEA v22.0, weighted average, CO2 only. CEA arithmetic: 1189.04 million tonnes of CO2 over 1761.28 billion units.' },
    2024: { v: 0.710, status: 'single', label: 'FY 2024-25', src: ['ZC', 'CN'], note: 'Two secondary readings of CEA v21.0 agree. CEA\'s own table was not read.' },
    2023: { v: null, status: 'held', label: 'FY 2023-24', src: ['ZC', 'CN'], note: 'Secondary sources give 0.727 and 0.716 for this year. FriVis will not pick one. Enter the factor from CEA\'s own table.' }
  };

  /* Fallbacks used ONLY when nothing better exists. They are marked as screening values wherever they appear. */
  var GRID_WORLD = { v: 0.458, status: 'single', label: 'World average 2025', src: ['EMBER26'], note: 'Ember world average for power generation in 2025, in tonnes of CO2e per MWh. It is not a value for your country or grid. Use it for a first screening only and replace it with the factor your grid authority publishes.' };
  var CH = { ASSUMPTION_BASIS: ['Invoiced or metered', 'My own estimate'] };
  return { SRC: SRC, U: U, FUELS: FUELS, UNITS: UNITS, REFRIG: REFRIG, REFRIG_OTHER: REFRIG_OTHER, TRAVEL: TRAVEL, FREIGHT: FREIGHT, WASTE: WASTE, WASTE_ROUTES: WASTE_ROUTES, GRID_IN: GRID_IN, GRID_WORLD: GRID_WORLD, CH: CH };
})();
if (typeof module !== 'undefined') module.exports = FACTORS;
