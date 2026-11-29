/* FriVis spend-based factors: US EPA Supply Chain Greenhouse Gas Emission Factors v1.3 (NAICS-6, kg CO2e per 2022 US dollar, purchaser price).
   Source file: SupplyChainGHGEmissionFactors_v1.3.0_NAICS_CO2e_USD2022.csv (EPA ORD, July 2024), read through WebFetch on 2026-11-25.
   Only the commodities listed here were transcribed (about 85 of the 1,016). Each row was checked: without margins + margins = with margins.
   Row: [NAICS code, title, without margins, margins, with margins]. FriVis uses "with margins" (cradle to shelf), which EPA says suits buyers. */
var EEIO = (function () {
  var SRC = 'US EPA Supply Chain GHG Emission Factors v1.3 by NAICS-6 (Ingwersen, EPA ORD, 2024), CSV for 2022 US dollars. https://catalog.data.gov/dataset/supply-chain-greenhouse-gas-emission-factors-v1-3-by-naics-6';
  var RAW = [
    [111110, 'Soybean farming', 0.488, 0.044, 0.532], [111140, 'Wheat farming', 0.809, 0.04, 0.848], [111150, 'Corn farming', 0.809, 0.04, 0.848], [111211, 'Potato farming', 0.591, 0.041, 0.631],
    [111310, 'Orange groves', 0.429, 0.059, 0.488], [112111, 'Beef cattle ranching and farming', 2.847, 0.045, 2.893], [112310, 'Chicken egg production', 0.407, 0.031, 0.438],
    [212111, 'Bituminous coal and lignite surface mining', 0.747, 0.094, 0.841], [212210, 'Iron ore mining', 0.54, 0.054, 0.593], [212312, 'Crushed and broken limestone mining and quarrying', 0.193, 0.086, 0.279],
    [236220, 'Commercial and institutional building construction', 0.224, 0, 0.224], [237310, 'Highway, street and bridge construction', 0.255, 0, 0.255],
    [311211, 'Flour milling', 0.732, 0.037, 0.769], [311513, 'Cheese manufacturing', 0.936, 0.034, 0.969], [311920, 'Coffee and tea manufacturing', 0.313, 0.04, 0.353],
    [312111, 'Soft drink manufacturing', 0.173, 0.042, 0.214], [312120, 'Breweries', 0.209, 0.066, 0.274], [313210, 'Broadwoven fabric mills', 0.48, 0.027, 0.507],
    [315990, 'Apparel accessories and other apparel manufacturing', 0.06, 0.06, 0.12], [316210, 'Footwear manufacturing', 0.222, 0.06, 0.282], [321113, 'Sawmills', 0.227, 0.037, 0.264],
    [322121, 'Paper (except newsprint) mills', 0.603, 0.047, 0.649], [322211, 'Corrugated and solid fiber box manufacturing', 0.449, 0.03, 0.479],
    [325110, 'Petrochemical manufacturing', 0.794, 0.016, 0.811], [325180, 'Other basic inorganic chemical manufacturing', 0.974, 0.036, 1.01], [325211, 'Plastics material and resin manufacturing', 1.022, 0.024, 1.045],
    [325311, 'Nitrogenous fertilizer manufacturing', 1.114, 0.023, 1.137], [325412, 'Pharmaceutical preparation manufacturing', 0.045, 0.053, 0.099], [325620, 'Toilet preparation manufacturing', 0.136, 0.058, 0.194],
    [326111, 'Plastics bag and pouch manufacturing', 0.521, 0.023, 0.544], [326199, 'All other plastics product manufacturing', 0.344, 0.027, 0.371], [326211, 'Tire manufacturing (except retreading)', 0.233, 0.043, 0.276],
    [327120, 'Clay building material and refractories manufacturing', 0.399, 0.052, 0.451], [327211, 'Flat glass manufacturing', 0.537, 0.06, 0.597], [327310, 'Cement manufacturing', 3.846, 0.078, 3.924],
    [327320, 'Ready-mix concrete manufacturing', 0.54, 0.067, 0.606], [331110, 'Iron and steel mills and ferroalloy manufacturing', 0.769, 0.018, 0.787],
    [331313, 'Alumina refining and primary aluminum production', 1.003, 0.014, 1.018], [331420, 'Copper rolling, drawing, extruding and alloying', 0.316, 0.019, 0.334],
    [332710, 'Machine shops', 0.262, 0.016, 0.278], [332999, 'All other miscellaneous fabricated metal product manufacturing', 0.248, 0.024, 0.272], [333120, 'Construction machinery manufacturing', 0.201, 0.027, 0.228],
    [333415, 'Air-conditioning, heating and commercial refrigeration equipment manufacturing', 0.156, 0.028, 0.184], [334111, 'Electronic computer manufacturing', 0.03, 0.028, 0.058],
    [334210, 'Telephone apparatus manufacturing', 0.051, 0.045, 0.096], [334413, 'Semiconductor and related device manufacturing', 0.188, 0.028, 0.215], [335110, 'Electric lamp bulb and part manufacturing', 0.099, 0.074, 0.173],
    [335312, 'Motor and generator manufacturing', 0.133, 0.019, 0.152], [336111, 'Automobile manufacturing', 0.19, 0.05, 0.24], [336390, 'Other motor vehicle parts manufacturing', 0.242, 0.024, 0.265],
    [337211, 'Wood office furniture manufacturing', 0.184, 0.056, 0.24], [339112, 'Surgical and medical instrument manufacturing', 0.119, 0.037, 0.156],
    [423110, 'Automobile and other motor vehicle merchant wholesalers', 0.115, 0, 0.115], [424480, 'Fresh fruit and vegetable merchant wholesalers', 0.159, 0, 0.159], [441110, 'New car dealers', 0.073, 0, 0.073],
    [445110, 'Supermarkets and other grocery stores', 0.186, 0, 0.186], [452311, 'Warehouse clubs and supercenters', 0.164, 0, 0.164],
    [481111, 'Scheduled passenger air transportation', 0.644, 0, 0.644], [482111, 'Line-haul railroads', 0.466, 0, 0.466], [483111, 'Deep sea freight transportation', 0.816, 0, 0.816],
    [484110, 'General freight trucking, local', 0.595, 0, 0.595], [484121, 'General freight trucking, long-distance, truckload', 0.595, 0, 0.595], [492110, 'Couriers and express delivery services', 0.303, 0, 0.303],
    [493110, 'General warehousing and storage', 0.244, 0, 0.244], [511210, 'Software publishers', 0.036, 0.045, 0.08], [517311, 'Wired telecommunications carriers', 0.075, 0, 0.075],
    [518210, 'Data processing, hosting and related services', 0.093, 0, 0.093], [522110, 'Commercial banking', 0.059, 0, 0.059], [524126, 'Direct property and casualty insurance carriers', 0.033, 0, 0.033],
    [531120, 'Lessors of nonresidential buildings', 0.246, 0, 0.246], [541110, 'Offices of lawyers', 0.041, 0, 0.041], [541211, 'Offices of certified public accountants', 0.054, 0, 0.054],
    [541330, 'Engineering services', 0.103, 0, 0.103], [541511, 'Custom computer programming services', 0.084, 0, 0.084], [541512, 'Computer systems design services', 0.089, 0, 0.089],
    [541611, 'Administrative management and general management consulting services', 0.078, 0, 0.078], [541613, 'Marketing consulting services', 0.078, 0, 0.078], [541810, 'Advertising agencies', 0.085, 0, 0.085],
    [541910, 'Marketing research and public opinion polling', 0.08, 0, 0.08], [541990, 'All other professional, scientific and technical services', 0.08, 0, 0.08],
    [561110, 'Office administrative services', 0.1, 0, 0.1], [561320, 'Temporary help services', 0.051, 0, 0.051], [561612, 'Security guards and patrol services', 0.074, 0, 0.074],
    [561720, 'Janitorial services', 0.214, 0, 0.214], [562111, 'Solid waste collection', 0.988, 0, 0.988], [562211, 'Hazardous waste treatment and disposal', 0.988, 0, 0.988],
    [611310, 'Colleges, universities and professional schools', 0.14, 0, 0.14], [621111, 'Offices of physicians', 0.083, 0, 0.083], [622110, 'General medical and surgical hospitals', 0.145, 0, 0.145],
    [721110, 'Hotels and motels', 0.145, 0, 0.145], [722511, 'Full-service restaurants', 0.194, 0, 0.194], [811111, 'General automotive repair', 0.103, 0, 0.103],
    [811310, 'Commercial and industrial machinery repair and maintenance', 0.136, 0, 0.136], [812320, 'Drycleaning and laundry services', 0.158, 0, 0.158]
  ];
  var ROWS = RAW.filter(function (r) { return Math.abs(r[2] + r[3] - r[4]) <= 0.0015; });
  function get(code) { for (var i = 0; i < ROWS.length; i++) if (String(ROWS[i][0]) === String(code)) return { code: ROWS[i][0], title: ROWS[i][1], sef: ROWS[i][2], mef: ROWS[i][3], tot: ROWS[i][4] }; return null; }
  var OPTIONS = ROWS.map(function (r) { return [String(r[0]), r[1] + ' (NAICS ' + r[0] + ')']; });
  return { SRC: SRC, ROWS: ROWS, DROPPED: RAW.length - ROWS.length, get: get, OPTIONS: OPTIONS };
})();
if (typeof module !== 'undefined') module.exports = EEIO;
