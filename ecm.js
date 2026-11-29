/* FriVis energy conservation measures (ECMs): a library of measures by equipment and by industry, plus calculators
   that turn equipment data into kWh saved. The library names measures and says what to measure to size each one.
   It does not state typical savings: a saving depends on the plant, and FriVis has no sourced figure to give. */
var ECM = (function () {
  var NC = 'No cost', LC = 'Low cost', CAP = 'Capital';
  var GEN = []; // general measures by equipment area
  function g(area, id, name, what, size, cost, calc) { GEN.push({ area: area, id: id, name: name, what: what, size: size, cost: cost, calc: calc || null }); }

  /* ---- Motors and pumps ---- */
  g('Motors and pumps', 'mp1', 'Switch off idle motors, conveyors and pumps', 'Stop equipment that runs with no load. Add interlocks or timers where people forget.', 'Run hours and kW of each motor, and the hours it is idle.', NC, 'sched');
  g('Motors and pumps', 'mp2', 'Variable speed drive on pumps and fans with throttled flow', 'Where a valve or damper chokes the flow, a drive lowers the motor speed instead.', 'Motor kW, hours, present power under throttling, and the speed the process needs.', CAP, 'vfd');
  g('Motors and pumps', 'mp3', 'Replace old or rewound motors with high-efficiency motors', 'Replace motors that have been rewound more than once, or are oversized.', 'Shaft power, motor efficiency now and for the new motor, running hours.', CAP, 'motor');
  g('Motors and pumps', 'mp4', 'Right-size oversized motors and pumps', 'A motor running far below its rating wastes energy. Fit a smaller one, or trim the impeller.', 'Measured current and power against the nameplate.', CAP, null);
  g('Motors and pumps', 'mp5', 'Fix belt and coupling losses', 'Replace V-belts with cogged or synchronous belts, align couplings, lubricate.', 'Input power before and after.', LC, null);
  g('Motors and pumps', 'mp6', 'Reduce pipe and duct resistance', 'Remove unneeded bends, clean strainers and filters, enlarge undersized lines.', 'Pressure drop across the system and the flow.', LC, null);
  /* ---- Compressed air ---- */
  g('Compressed air', 'ca1', 'Find and fix compressed air leaks', 'Leaks run all hours. Use an ultrasonic detector and repair on a routine.', 'Compressor input power, the share of air that leaks (from a leak-down test), running hours.', LC, 'airleak');
  g('Compressed air', 'ca2', 'Lower the compressor discharge pressure to what the process needs', 'Each reduction in set pressure lowers compressor power.', 'Pressure needed at the furthest user, present set point, compressor power.', NC, null);
  g('Compressed air', 'ca3', 'Sequence compressors and add a variable speed unit for part load', 'Avoid several compressors running part loaded.', 'Load profile over a day and week.', CAP, null);
  g('Compressed air', 'ca4', 'Use blowers or electric tools in place of compressed air for non-critical jobs', 'Compressed air is an expensive way to move air or power a tool.', 'Compressed air used by each such job.', LC, null);
  g('Compressed air', 'ca5', 'Take intake air from the coolest place and keep filters clean', 'Cool air is denser, so the compressor works less per unit of air.', 'Intake temperature and filter pressure drop.', LC, null);
  /* ---- Boilers and steam ---- */
  g('Boilers and steam', 'bs1', 'Tune the boiler air-to-fuel ratio and check flue gas oxygen', 'Excess air carries heat up the stack. Tune the burner and fit an oxygen trim if worthwhile.', 'Flue gas oxygen and temperature, fuel used, steam produced.', LC, 'boiler');
  g('Boilers and steam', 'bs2', 'Insulate steam and condensate lines, valves and flanges', 'Bare surfaces lose heat all year.', 'Surface area and temperature of each bare section.', LC, null);
  g('Boilers and steam', 'bs3', 'Repair steam traps and steam leaks', 'A failed trap passes live steam. Survey traps on a routine.', 'Number of failed traps and their orifice size.', LC, null);
  g('Boilers and steam', 'bs4', 'Return condensate and recover flash steam', 'Condensate is hot treated water. Returning it saves fuel and water treatment.', 'Share of condensate returned and its temperature.', LC, null);
  g('Boilers and steam', 'bs5', 'Economiser or air preheater on the flue gas', 'Recover heat from flue gas to heat feed water or combustion air.', 'Flue gas temperature and flow.', CAP, 'boiler');
  g('Boilers and steam', 'bs6', 'Control boiler blowdown', 'Too much blowdown wastes heat and water. Automatic control matches it to water quality.', 'Blowdown rate and water conductivity.', LC, null);
  g('Boilers and steam', 'bs7', 'Match boiler capacity and pressure to the load', 'Shut an oversized boiler or lower the steam pressure to what users need.', 'Steam demand profile.', NC, null);
  /* ---- Furnaces or kilns ---- */
  g('Furnaces or kilns', 'fk1', 'Improve furnace insulation and seal openings and doors', 'Heat escapes through damaged lining and open doors.', 'Surface temperatures and opening times.', LC, null);
  g('Furnaces or kilns', 'fk2', 'Recover waste heat from exhaust gas', 'Use hot exhaust to preheat air or charge, or to raise steam.', 'Exhaust temperature, flow and hours.', CAP, null);
  g('Furnaces or kilns', 'fk3', 'Tune combustion and control excess air', 'Burner tuning and oxygen monitoring.', 'Flue gas oxygen and fuel use per tonne of product.', LC, null);
  g('Furnaces or kilns', 'fk4', 'Avoid idle holding at temperature and improve batch scheduling', 'Plan loads so the furnace is not held hot waiting.', 'Hours at temperature without load.', NC, null);
  /* ---- Cooling and air conditioning ---- */
  g('Cooling and air conditioning', 'ac1', 'Raise the chilled water temperature set point where the process allows', 'A warmer set point lowers chiller power.', 'Present set point, chiller power, process limit.', NC, null);
  g('Cooling and air conditioning', 'ac2', 'Clean condensers and evaporators and treat cooling water', 'Fouled heat exchangers raise power use.', 'Approach temperatures and compressor power.', LC, null);
  g('Cooling and air conditioning', 'ac3', 'Variable speed drives on chilled water pumps and cooling tower fans', 'Match flow to load.', 'Pump and fan kW and the load profile.', CAP, 'vfd');
  g('Cooling and air conditioning', 'ac4', 'Seal leaks and doors in cold rooms and add strip curtains', 'Warm air entering a cold room raises load.', 'Door open time and compressor hours.', LC, null);
  g('Cooling and air conditioning', 'ac5', 'Schedule air conditioning to occupancy and use set points', 'Turn off cooling when areas are empty.', 'Hours of use against hours of occupancy.', NC, 'sched');
  g('Cooling and air conditioning', 'ac6', 'Replace old air conditioners and chillers with efficient models', 'Efficiency of old units is poor compared with current models.', 'Rated efficiency and hours of use.', CAP, null);
  /* ---- Lighting ---- */
  g('Lighting', 'li1', 'Replace old lamps with LED fittings', 'Lower watts for the same light.', 'Number of fittings, watts now and after, running hours.', LC, 'lighting');
  g('Lighting', 'li2', 'Use daylight, occupancy sensors and timers', 'Switch off or dim when not needed.', 'Hours the lights run unoccupied or in daylight.', LC, 'sched');
  g('Lighting', 'li3', 'Reduce lighting levels where they exceed the task need', 'Remove surplus lamps or lower output.', 'Measured lux against the task level.', NC, 'lighting');
  g('Lighting', 'li4', 'Clean fittings and reflectors; repaint walls light', 'Dirt reduces output.', 'Lux before and after cleaning.', LC, null);
  /* ---- Servers and IT ---- */
  g('Servers and IT equipment', 'it1', 'Consolidate and virtualise lightly used servers', 'Fewer machines at higher use.', 'Server power and utilisation.', CAP, null);
  g('Servers and IT equipment', 'it2', 'Switch off idle equipment and use power management', 'Computers and screens left on overnight.', 'Hours on against hours used.', NC, 'sched');
  g('Servers and IT equipment', 'it3', 'Raise the data hall temperature set point within the equipment limits', 'Warmer supply air lowers cooling power.', 'Present set point, cooling power, equipment limits.', NC, null);
  g('Servers and IT equipment', 'it4', 'Separate hot and cold air (aisle containment)', 'Stops hot and cold air mixing.', 'Inlet temperatures and cooling power.', LC, null);
  /* ---- Process machinery ---- */
  g('Process machinery', 'pm1', 'Cut idle running of production machines', 'Shut down between batches or shifts.', 'Machine power at idle and the idle hours.', NC, 'sched');
  g('Process machinery', 'pm2', 'Recover heat from process streams', 'Use hot outputs to heat inputs.', 'Stream temperature, flow and hours.', CAP, null);
  g('Process machinery', 'pm3', 'Schedule production to avoid peak demand', 'Shift loads away from peak periods where the tariff charges for demand.', 'Demand by half hour from the meter.', NC, null);
  /* ---- Always shown ---- */
  g('Electricity supply and billing', 'es1', 'Improve power factor with capacitors', 'A low power factor can attract a penalty and raises losses.', 'Power factor and kVA demand from bills.', CAP, null);
  g('Electricity supply and billing', 'es2', 'Reduce contract demand to match the actual peak', 'Paying for demand you never use.', 'Highest demand over 12 months against contract demand.', NC, null);
  g('Electricity supply and billing', 'es3', 'Check the tariff category and time-of-day options', 'The right tariff can lower cost with no change in use.', 'Present tariff and the load by time of day.', NC, null);
  g('Electricity supply and billing', 'es4', 'Balance phase loads and fix voltage problems', 'Unbalance and low voltage raise losses.', 'Phase currents and voltage readings.', LC, null);
  g('Renewable energy', 're1', 'Rooftop or ground-mounted solar', 'Generate part of your electricity on site.', 'Usable roof or land area, load profile, expected yield from a design or supplier.', CAP, 'solar');
  g('Renewable energy', 're2', 'Solar water heating or heat pump for low-temperature heat', 'Replace fuel or electric heating for hot water.', 'Hot water demand and temperature.', CAP, null);
  g('Management', 'mg1', 'Install sub-meters on the biggest loads', 'You cannot manage what you cannot see.', 'List of loads over a set size.', LC, null);
  g('Management', 'mg2', 'Set up monthly energy review with specific energy consumption', 'Track energy per unit of product and look at the outliers.', 'Monthly energy and output.', NC, null);
  g('Management', 'mg3', 'Train operators and set shift checklists', 'Simple habits remove waste.', 'Observed practices.', NC, null);

  /* ---- Industry-specific measures. "for" names sub-industries (exact names from the industry list) or sector ids. ---- */
  var IND = [];
  function ind(forNames, id, name, what, size, cost, calc) { IND.push({ f: forNames, area: 'Industry-specific', id: id, name: name, what: what, size: size, cost: cost, calc: calc || null }); }
  ind(['Textiles and apparel'], 'tx1', 'Spinning and weaving: tune humidification plants and control air handling', 'Humidity plants run many hours. Control to set points and fit drives on fans and pumps.', 'Plant power, run hours and humidity records.', LC);
  ind(['Textiles and apparel'], 'tx2', 'Dyeing and finishing: recover heat from hot effluent and condensate', 'Preheat fresh water with outgoing heat; return condensate.', 'Effluent temperature and flow.', CAP);
  ind(['Textiles and apparel'], 'tx3', 'Stenters and dryers: insulate, optimise exhaust and recover heat', 'Dryers lose heat in exhaust air.', 'Exhaust temperature and fuel use.', CAP);
  ind(['Iron and steel'], 'st1', 'Electric arc furnace: improve charge mix, power-on time and slag practice', 'Reduce tap-to-tap time and electricity per tonne.', 'kWh per tonne of steel by heat.', LC);
  ind(['Iron and steel'], 'st2', 'Reheating furnace: recuperator, tight control of excess air and avoiding hot holding', 'Keep furnace efficient.', 'Fuel per tonne rolled.', CAP);
  ind(['Iron and steel'], 'st3', 'Recover waste heat and process gases', 'Use hot gas for power or process.', 'Gas flow and temperature.', CAP);
  ind(['Aluminium and other metals'], 'al1', 'Melting furnace: improve insulation, heat recovery and charging practice', 'Lower energy per tonne melted.', 'Fuel or kWh per tonne.', CAP);
  ind(['Aluminium and other metals'], 'al2', 'Smelter: improve current efficiency and reduce anode effects', 'Smelting power dominates. Process control matters most.', 'kWh per tonne of metal.', CAP);
  ind(['Cement and building materials'], 'cm1', 'Kiln: improve combustion and reduce false air and heat loss; use alternative fuels where permitted', 'Lower fuel per tonne of clinker.', 'Fuel (GJ) per tonne of clinker.', CAP);
  ind(['Cement and building materials'], 'cm2', 'Grinding: higher-efficiency mills, separators and drives', 'Grinding is a large share of cement power.', 'kWh per tonne of cement.', CAP);
  ind(['Cement and building materials'], 'cm3', 'Waste heat recovery to make power from kiln exhaust', 'Use exhaust and cooler heat.', 'Exhaust flow and temperature.', CAP);
  ind(['Glass and ceramics'], 'gl1', 'Furnace or kiln: insulation, heat recovery and oxygen control', 'Large share of fuel.', 'Fuel per tonne melted or fired.', CAP);
  ind(['Glass and ceramics'], 'gl2', 'Kiln scheduling and better loading', 'Fire full loads.', 'Loading data.', NC);
  ind(['Chemicals and fertilisers'], 'ch1', 'Heat integration across process streams', 'Use hot streams to heat cold ones.', 'Stream data from the process engineers.', CAP);
  ind(['Chemicals and fertilisers'], 'ch2', 'Compressor and refrigeration efficiency', 'Large compressors dominate power.', 'Compressor kW and loading.', CAP);
  ind(['Chemicals and fertilisers'], 'ch3', 'Optimise steam system and distillation column operation', 'Reboiler steam is often the largest user.', 'Steam per tonne of product.', LC);
  ind(['Pharmaceuticals', 'Medical devices', 'Semiconductors'], 'ph1', 'Clean room air handling: reduce air changes where validation allows; fit drives', 'Air handling dominates power.', 'Air changes and fan power.', CAP);
  ind(['Pharmaceuticals', 'Medical devices', 'Semiconductors'], 'ph2', 'Chilled water and HVAC set points and heat recovery', 'Temperature and humidity set points set cooling and reheating load.', 'Cooling load and reheat energy.', LC);
  ind(['Plastics and rubber'], 'pl1', 'Injection moulding and extrusion: insulate barrels, use servo drives, cut idle', 'Heaters and hydraulics lose energy.', 'kWh per kg of product.', LC);
  ind(['Plastics and rubber'], 'pl2', 'Cooling water and chiller optimisation', 'Moulds need cooling.', 'Chiller power and flow.', LC);
  ind(['Paper and pulp'], 'pp1', 'Dryer section: improve hood, steam use and condensate return', 'Drying uses most of the steam.', 'Steam per tonne of paper.', CAP);
  ind(['Paper and pulp'], 'pp2', 'Refining and pumping: variable speed drives and right-sizing', 'Large motors.', 'Motor kW and loading.', CAP);
  ind(['Dairy', 'Food and beverage processing', 'Meat, poultry and seafood processing', 'Sugar and ethanol', 'Brewing, distilling and soft drinks'], 'fd1', 'Refrigeration: floating head pressure, clean condensers, door and seal control', 'Cold stores and process chilling.', 'Compressor power and hours.', LC);
  ind(['Dairy', 'Food and beverage processing', 'Meat, poultry and seafood processing', 'Sugar and ethanol', 'Brewing, distilling and soft drinks'], 'fd2', 'Pasteuriser, cooker and evaporator heat recovery', 'Recover heat from hot product and condensate.', 'Flow and temperatures.', CAP);
  ind(['Dairy', 'Food and beverage processing', 'Meat, poultry and seafood processing', 'Sugar and ethanol', 'Brewing, distilling and soft drinks'], 'fd3', 'Boiler fuel: burn available residues (bagasse, husk) efficiently; tune the boiler', 'Use residue fuels well.', 'Fuel and steam data.', LC);
  ind(['Automotive and engineering', 'Machinery and equipment', 'Metal products and fabrication', 'Electronics and electrical', 'Aerospace and defence', 'Shipbuilding and rail equipment'], 'en1', 'Heat treatment and paint shop ovens: insulate, recover heat, schedule loads', 'Ovens run hot for long hours.', 'Oven fuel or power per load.', LC);
  ind(['Automotive and engineering', 'Machinery and equipment', 'Metal products and fabrication', 'Electronics and electrical', 'Aerospace and defence', 'Shipbuilding and rail equipment'], 'en2', 'Machine tools: switch off coolant pumps, hydraulics and spindles at idle', 'Idle machines use power.', 'Idle power and hours.', NC, 'sched');
  ind(['Printing and packaging', 'Wood and furniture', 'Leather and footwear'], 'pr1', 'Dryers and presses: recover heat and cut idle running', 'Dryers and presses consume heat and power.', 'Energy per unit.', LC);
  ind(['Hotels and resorts', 'Restaurants and catering', 'Cafés, bars and quick-service chains'], 'ho1', 'Hot water: heat pump or solar pre-heating; insulate pipes', 'Hot water is a large part of hotel energy.', 'Hot water use and fuel or power.', CAP);
  ind(['Hotels and resorts', 'Restaurants and catering', 'Cafés, bars and quick-service chains'], 'ho2', 'Guest room controls: key-card master switch, set points for empty rooms', 'Rooms empty most of the day.', 'Room occupancy and room power.', LC);
  ind(['Hotels and resorts', 'Restaurants and catering', 'Cafés, bars and quick-service chains'], 'ho3', 'Kitchen: ventilation controls, efficient cooking equipment and refrigeration', 'Ventilation and cooking dominate.', 'Kitchen power and gas.', LC);
  ind(['Hospitals', 'Clinics and diagnostic centres', 'Elder care and rehabilitation'], 'hs1', 'Heating, cooling and ventilation: scheduling by area; heat recovery from exhaust air', 'Hospitals run all hours, but many areas are not in use.', 'Zone schedules and load.', CAP);
  ind(['Hospitals', 'Clinics and diagnostic centres', 'Elder care and rehabilitation'], 'hs2', 'Steam and laundry: heat recovery and efficient boilers', 'Laundry and sterilisation use steam.', 'Steam use.', CAP);
  ind(['Data centres and hosting', 'IT and software services', 'Business process outsourcing'], 'dc1', 'Cooling: free cooling where climate allows, higher supply temperatures, containment', 'Cooling is a large share of data centre power.', 'PUE and cooling power.', CAP);
  ind(['Data centres and hosting'], 'dc2', 'Server refresh and workload consolidation', 'Newer servers do more per watt.', 'Server power and utilisation.', CAP);
  ind(['Grocery and supermarkets', 'General retail and department stores', 'Franchised retail and food outlets', 'Electronics and appliance retail', 'Other trade'], 'rt1', 'Refrigerated display: doors on cabinets, night covers, efficient fans', 'Open cabinets lose cold.', 'Cabinet power.', CAP);
  ind(['Grocery and supermarkets', 'General retail and department stores', 'Franchised retail and food outlets', 'Electronics and appliance retail', 'Other trade'], 'rt2', 'Store lighting and HVAC controls', 'Lighting and cooling dominate shops.', 'Store power by hour.', LC);
  ind(['Warehousing and cold chain', 'Agricultural services and cold storage'], 'cs1', 'Cold store: insulation, seals, defrost control, floating pressure', 'Cold stores run all year.', 'Compressor power and defrost hours.', LC);
  ind(['Water supply', 'Sewage and wastewater treatment'], 'wu1', 'Pumping: right-size pumps, variable speed drives, reduce leakage', 'Pumping is the main energy use of water systems.', 'kWh per cubic metre pumped.', CAP, 'vfd');
  ind(['Sewage and wastewater treatment'], 'wu2', 'Aeration: fine-bubble diffusers, dissolved oxygen control, efficient blowers', 'Aeration is the main use at treatment plants.', 'Blower power and dissolved oxygen.', CAP);
  ind(['Coal and lignite mining', 'Metal ore mining', 'Stone, sand and quarrying', 'Salt and other minerals', 'Mining services', 'Other mining'], 'mn1', 'Dewatering and ventilation: variable speed drives and demand control', 'Pumps and fans run continuously.', 'Motor kW and hours.', CAP, 'vfd');
  ind(['Coal and lignite mining', 'Metal ore mining', 'Stone, sand and quarrying', 'Salt and other minerals', 'Mining services', 'Other mining'], 'mn2', 'Haul roads and fleet: shorter routes, load control, idle reduction', 'Diesel for haulage is a large share.', 'Fuel per tonne moved.', LC);
  ind(['Crop farming', 'Horticulture and floriculture', 'Plantations (tea, coffee, rubber, palm, spices)', 'Livestock farming', 'Poultry and egg farming', 'Fisheries and aquaculture'], 'ag1', 'Irrigation pumps: right-size, replace foot valves and pipes, use solar pumps', 'Irrigation pumping dominates electricity or diesel.', 'Pump kW, hours and head.', CAP, 'vfd');
  ind(['Mobile and broadband operators', 'Telecom towers and infrastructure', 'Satellite and broadcasting infrastructure', 'Other telecom'], 'tc1', 'Tower and shelter cooling: free cooling, higher set points, efficient power systems', 'Cooling and power conversion losses.', 'Site power and temperatures.', LC);
  ind(['Road freight and logistics', 'Passenger road transport (bus, taxi, ride-hailing)', 'Courier and e-commerce delivery', 'Other transport'], 'tr1', 'Fleet: route planning, idle reduction, driver training, tyre pressure', 'Fuel is the main cost.', 'Fuel per kilometre per vehicle.', LC);
  ind(['Property ownership and leasing', 'Facilities management', 'Co-working and serviced offices', 'Property development', 'Management consulting', 'Legal and accounting', 'Architecture and engineering design', 'Advertising and market research', 'Testing, inspection and laboratories', 'Staffing and facilities support', 'Research and development', 'Other professional services', 'Banks', 'NBFCs and lenders', 'Insurance', 'Asset and fund managers', 'Private equity and venture capital', 'Brokerage and exchanges', 'Fintech and payments', 'Other financial services'], 'of1', 'Office building: air conditioning schedule and set points, LED lighting, lift and pump controls', 'Offices use cooling, lighting and equipment.', 'Building power by hour.', LC, 'sched');
  ind(['Schools', 'Colleges and universities', 'Research institutions', 'Training and coaching'], 'ed1', 'Campus: lighting and fan controls, cooling schedules, solar roofs', 'Campuses are empty outside term time.', 'Load profile and term calendar.', LC);
  ind(['Government department or local body'], 'pb1', 'Street lighting and public buildings: LED retrofit, timers or controls, efficient pumps', 'Street lighting and pumping are large public loads.', 'Number of lights and hours.', LC, 'lighting');


  /* ---- Gap fillers: specific measures for sub-industries not covered above, then a fallback for every sector ---- */
  ind(['Cosmetics and personal care', 'Tobacco', 'Toys, sports goods and other consumer goods', 'Other manufacturing'], 'mf1', 'Process heating and cooling: insulate vessels and lines, recover heat, tune controls', 'Mixing, drying and curing use heat and chilled water.', 'Heat and chilled water used per batch.', LC);
  ind(['Cosmetics and personal care', 'Tobacco', 'Toys, sports goods and other consumer goods', 'Other manufacturing'], 'mf2', 'Moulding, filling and packing lines: stop idle running and fit drives', 'Lines often run empty between batches.', 'Idle power and hours.', NC, 'sched');
  ind(['Forestry and logging', 'Other agriculture'], 'fo1', 'Machinery and vehicles: idle reduction, maintenance, route planning for haulage', 'Diesel for machinery is the main energy use.', 'Fuel per hectare or per tonne.', LC);
  ind(['Power generation (thermal)'], 'pg1', 'Plant heat rate: tune combustion, condenser vacuum, feed water heaters and air preheater', 'Heat rate decides fuel burned per unit generated.', 'Heat rate and its deviation from design.', CAP);
  ind(['Power generation (thermal)'], 'pg2', 'Auxiliary power: variable speed drives on fans and pumps, right-sizing, coal handling controls', 'Auxiliary consumption reduces net output.', 'Auxiliary power as % of generation.', CAP, 'vfd');
  ind(['Renewable power'], 'rp1', 'Keep availability high: panel cleaning schedule, inverter and tracker checks', 'Output depends on availability and soiling.', 'Generation against expected for irradiance.', LC);
  ind(['Renewable power'], 'rp2', 'Reduce site auxiliary and night-time power use', 'Substations and cooling draw power.', 'Auxiliary kWh by month.', NC);
  ind(['Power transmission and distribution'], 'td1', 'Cut technical losses: reconductoring, better transformer loading, reactive power compensation', 'Losses depend on loading and voltage.', 'Energy input against energy delivered by feeder.', CAP);
  ind(['Power transmission and distribution'], 'td2', 'Replace old distribution transformers and balance phase loads', 'No-load and load losses.', 'Transformer ratings and loading.', CAP);
  ind(['Oil and gas'], 'og1', 'Recover flare and vent gas; tune fired heaters; improve compressor efficiency', 'Fuel gas and flaring are large energy uses.', 'Flare gas volumes and heater flue gas data.', CAP);
  ind(['Oil and gas'], 'og2', 'Heat integration and pumps and fans with variable speed drives', 'Reduce fuel and power.', 'Stream and motor data.', CAP, 'vfd');
  ind(['Fuel retail and distribution', 'Energy services', 'Other energy'], 'fu1', 'Canopy and forecourt LED lighting, dispenser and pump controls, building cooling', 'Retail sites run long hours.', 'Site power by hour.', LC, 'lighting');
  ind(['Hydrogen and biofuels'], 'hy1', 'Electrolyser or reactor efficiency, heat integration, compressor efficiency', 'Power and heat per unit product.', 'kWh per kg or per litre.', CAP);
  ind(['Waste collection and recycling'], 'wc1', 'Fleet routing, idle reduction and driver training; efficient sorting and shredding plant', 'Diesel for collection dominates.', 'Fuel per tonne collected.', LC);
  ind(['Landfill and waste-to-energy', 'Other utilities'], 'lf1', 'Capture and use landfill gas; cut auxiliary power on pumps and blowers', 'Gas capture and auxiliary loads.', 'Gas flow and plant auxiliary power.', CAP, 'vfd');
  ind(['Residential building contractor', 'Commercial building contractor', 'Roads, bridges, rail and other infrastructure', 'Specialist trades (electrical, plumbing, finishing)', 'Other construction'], 'cn1', 'Site power: connect to the grid instead of diesel generators, size generators to the load, switch off idle plant', 'Site generators often run part loaded.', 'Generator fuel per hour and load.', LC);
  ind(['Residential building contractor', 'Commercial building contractor', 'Roads, bridges, rail and other infrastructure', 'Specialist trades (electrical, plumbing, finishing)', 'Other construction'], 'cn2', 'Plant and vehicles: idle limits, maintenance, operator training; efficient batching or asphalt plant', 'Diesel for plant and vehicles.', 'Fuel per hour or per tonne.', LC);
  ind(['Brokerage and agencies', 'Other real estate', 'Travel agencies and tour operators', 'Software products and SaaS', 'Internet platforms and marketplaces', 'Electronics services and repair', 'Other IT', 'Other healthcare', 'Pharmacies and medical retail', 'Education technology', 'Other education', 'Public sector enterprise', 'Non-profit or foundation', 'Religious or community organisation', 'International organisation', 'Other public body'], 'of2', 'Office or premises: air conditioning schedule and set points, LED lighting, equipment power management', 'Offices use cooling, lighting and equipment.', 'Building power by hour.', LC, 'sched');
  ind(['Software products and SaaS', 'Internet platforms and marketplaces'], 'cl1', 'Cloud and servers: right-size instances, switch off idle environments, pick efficient regions', 'Compute is the main use for software firms.', 'Instance hours and utilisation.', NC);
  ind(['Rail transport'], 'rl1', 'Traction power: regenerative braking, driver training, timetable smoothing; efficient stations and depots', 'Traction dominates.', 'kWh or litres per train-km.', LC);
  ind(['Aviation'], 'av1', 'Ground power and air conditioning in place of the aircraft auxiliary power unit; single-engine taxi where safe; weight reduction', 'Ground operations and flight planning.', 'Fuel per flight hour.', LC);
  ind(['Shipping and ports'], 'sp1', 'Speed and trim optimisation, hull and propeller cleaning; shore power at berth; electric port equipment', 'Ships burn fuel at sea and at berth.', 'Fuel per nautical mile.', LC);
  ind(['Pipelines'], 'pi1', 'Pump or compressor station efficiency: drives, scheduling, drag reduction', 'Stations use most of the energy.', 'kWh or fuel per unit moved.', CAP, 'vfd');
  ind(['Online retail', 'Wholesale and distribution', 'Vehicle sales and repair'], 'wh1', 'Warehouse and showroom: LED lighting with sensors, dock door seals, conveyor and charger scheduling, workshop air leaks', 'Lighting, material handling and workshop air.', 'Site power by hour.', LC, 'lighting');
  ind(['Entertainment, sports and recreation', 'Events and exhibitions', 'Other hospitality'], 'en3', 'Venues: lighting and HVAC scheduling, pool or water heating controls, efficient stage and display lighting', 'Venues have peaks and long idle periods.', 'Load profile against the event calendar.', LC);
  ind(['Publishing and printing media'], 'md1', 'Presses and dryers: heat recovery and idle stop', 'Dryers and presses use heat and power.', 'Energy per unit.', LC);
  ind(['Broadcasting and streaming', 'Film and production', 'Gaming', 'Other media'], 'md2', 'Studios and servers: efficient lighting, cooling set points, switch-off routines, efficient servers', 'Lighting, cooling and servers.', 'Studio power by hour.', LC, 'lighting');

  /* Sector fallbacks: shown for every company in the sector, whatever its sub-industry. */
  var SECT = {
    manufacturing: 'Map where the heat and power go by process step. Most plants find the biggest losses in steam, compressed air, motors and idle running.',
    agri: 'List the engines, pumps and cold stores and what each uses. Irrigation pumping, cold storage and machinery fuel are the usual large uses.',
    mining: 'Map diesel use by activity (drilling, loading, hauling) and electricity by pumping, ventilation, crushing and processing.',
    energy: 'Measure auxiliary power, losses and flaring. Compare your plant against its design performance.',
    utilities: 'Pumping, aeration, and collection fleets are the main uses. Measure kWh per cubic metre or per tonne.',
    construction: 'Site power and the plant fleet use most energy. Compare fuel per hour against the equipment rating.',
    realestate: 'Building cooling, lighting and lifts use most of the energy. Measure by tenant and common area.',
    transport: 'Fuel per kilometre, per hour or per tonne moved is the key figure. Review routes, speeds and idling.',
    trade: 'Lighting, refrigeration and cooling dominate shops and warehouses. Measure by store and by hour.',
    hospitality: 'Hot water, cooling, kitchens and laundry dominate. Measure by occupied room or per cover.',
    it: 'Servers, cooling and the office dominate. Track power per user or per workload.',
    telecom: 'Network sites, cooling and power conversion dominate. Measure kWh per site and per unit of traffic.',
    prof: 'Offices dominate: cooling, lighting and equipment. Measure by floor and by hour.',
    finance: 'Branches and data centres dominate. Measure kWh per branch and per employee.',
    health: 'Heating, cooling, ventilation, steam and medical equipment dominate. Measure by zone.',
    education: 'Lighting, fans and cooling of buildings dominate. Compare use with the term calendar.',
    media: 'Studios, servers and printing plant dominate. Measure by production.',
    public: 'Buildings, street lighting and pumping dominate. Measure kWh per building and per light.',
    other: 'List every energy-using item and measure the biggest ones first.'
  };
  Object.keys(SECT).forEach(function (k) {
    IND.push({ f: ['sector:' + k], area: 'Industry-specific', id: 'sx_' + k, name: 'Energy map of the main loads in your sector', what: SECT[k], size: 'Meter readings or run-hour records for each of the biggest loads.', cost: NC, calc: null });
  });

  var AREAS_ALWAYS = ['Electricity supply and billing', 'Renewable energy', 'Management'];

  /* ---- Calculators: physical formulas, with inputs the user must supply. No defaults. ---- */
  var CALC = {
    lighting: { name: 'Lighting retrofit or reduction', fields: ['n', 'w_old', 'w_new', 'hours'], formula: 'fittings × (watts before − watts after) × hours a year ÷ 1,000',
      run: function (r) { return r.n * (r.w_old - r.w_new) * r.hours / 1000; } },
    motor: { name: 'Higher-efficiency motor', fields: ['shaft_kw', 'eff_old', 'eff_new', 'hours'], formula: 'shaft power × (1 ÷ efficiency now − 1 ÷ efficiency new) × hours',
      run: function (r) { return r.shaft_kw * (1 / (r.eff_old / 100) - 1 / (r.eff_new / 100)) * r.hours; } },
    vfd: { name: 'Variable speed drive on a pump or fan', fields: ['full_kw', 'hours', 'cur_pct', 'speed_pct'], formula: 'rated input power × hours × (present power % − (speed %)³)  (affinity law for pumps and fans)',
      run: function (r) { return r.full_kw * r.hours * (r.cur_pct / 100 - Math.pow(r.speed_pct / 100, 3)); } },
    airleak: { name: 'Compressed air leak reduction', fields: ['comp_kw', 'hours', 'leak_pct', 'target_pct'], formula: 'compressor input power × hours × (leakage % now − leakage % after) ÷ 100',
      run: function (r) { return r.comp_kw * r.hours * (r.leak_pct - r.target_pct) / 100; } },
    boiler: { name: 'Boiler or heat recovery efficiency gain', fields: ['line', 'eff_old', 'eff_new'], formula: 'fuel energy now × (1 − efficiency now ÷ efficiency after)',
      run: function (r, ctx) { return ctx.fuelKwh(r.line) * (1 - r.eff_old / r.eff_new); } },
    solar: { name: 'On-site solar', fields: ['kwp', 'yield'], formula: 'kWp installed × your yield per kWp a year (from a design or supplier)',
      run: function (r) { return r.kwp * r.yield; } },
    sched: { name: 'Switching off or scheduling', fields: ['kw', 'hours_off'], formula: 'power saved while off × hours a year',
      run: function (r) { return r.kw * r.hours_off; } }
  };
  var CALC_ORDER = ['lighting', 'motor', 'vfd', 'airleak', 'boiler', 'solar', 'sched'];
  var LABELS = {
    n: 'Number of fittings', w_old: 'Watts per fitting now', w_new: 'Watts per fitting after', hours: 'Running hours a year',
    shaft_kw: 'Average shaft power, kW', eff_old: 'Efficiency now, %', eff_new: 'Efficiency after, %',
    full_kw: 'Motor input power at full flow, kW', cur_pct: 'Present power as % of full flow power (measured)', speed_pct: 'Average speed after the drive, % of full speed',
    comp_kw: 'Compressor average input power, kW', leak_pct: 'Leakage now, % of air produced', target_pct: 'Leakage after repair, % of air produced',
    line: 'Which of your fuel lines', kw: 'Power saved while off, kW', hours_off: 'Hours a year it is off', kwp: 'Installed size, kWp', yield: 'Expected yield, kWh per kWp a year'
  };

  /* ---- Measures that apply to a company, from its equipment and industry answers ---- */
  function suggest(a, ctx) {
    var loads = a.r_en_loads || [];
    var areas = loads.filter(function (x) { return x !== 'Other'; }).concat(AREAS_ALWAYS);
    var out = GEN.filter(function (m) { return areas.indexOf(m.area) >= 0; });
    var sub = a.i_sub;
    var sec = 'sector:' + a.i_sector;
    IND.forEach(function (m) { if (m.f.indexOf(sub) >= 0 || m.f.indexOf(sec) >= 0) out.push(m); });
    return out;
  }
  function get(id) { var all = GEN.concat(IND); for (var i = 0; i < all.length; i++) if (all[i].id === id) return all[i]; return null; }
  return { GEN: GEN, IND: IND, CALC: CALC, CALC_ORDER: CALC_ORDER, LABELS: LABELS, suggest: suggest, get: get, AREAS_ALWAYS: AREAS_ALWAYS };
})();
if (typeof module !== 'undefined') module.exports = ECM;
