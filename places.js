// Places: turns what someone types ("Chelsea", "120 W 42nd St", "10025") into a point on the map.
// To support another city, replace the lists in this file.
(function (root) {
  // name, latitude, longitude, area (M Manhattan, B Brooklyn, Q Queens, X Bronx, S Staten Island, J beyond the city), other names
  const LIST = [
    ['Financial District', 40.7075, -74.0100, 'M', 'fidi|wall street|fulton street'], ['Battery Park City', 40.7115, -74.0165, 'M', 'brookfield place'],
    ['World Trade Center', 40.7126, -74.0099, 'M', 'oculus|wtc'], ['Seaport', 40.7065, -74.0030, 'M', 'south street seaport'],
    ['Tribeca', 40.7175, -74.0085, 'M', ''], ['City Hall', 40.7130, -74.0060, 'M', 'civic center'], ['Chinatown', 40.7158, -73.9970, 'M', ''],
    ['Lower East Side', 40.7180, -73.9870, 'M', 'les|delancey'], ['Little Italy', 40.7193, -73.9970, 'M', ''], ['Nolita', 40.7228, -73.9950, 'M', ''],
    ['SoHo', 40.7233, -74.0010, 'M', ''], ['NoHo', 40.7285, -73.9930, 'M', ''], ['Hudson Square', 40.7265, -74.0070, 'M', ''],
    ['East Village', 40.7270, -73.9840, 'M', 'alphabet city|tompkins square'], ['Astor Place', 40.7300, -73.9910, 'M', ''],
    ['Greenwich Village', 40.7320, -73.9990, 'M', 'the village|washington square|nyu'], ['West Village', 40.7350, -74.0040, 'M', ''],
    ['Union Square', 40.7355, -73.9905, 'M', ''], ['Gramercy', 40.7370, -73.9835, 'M', 'gramercy park'], ['Stuyvesant Town', 40.7315, -73.9775, 'M', 'stuytown'],
    ['Meatpacking District', 40.7405, -74.0065, 'M', 'meatpacking'], ['Chelsea', 40.7450, -74.0000, 'M', 'chelsea market'], ['Flatiron', 40.7410, -73.9895, 'M', 'flatiron district|madison square park'],
    ['NoMad', 40.7450, -73.9880, 'M', ''], ['Kips Bay', 40.7420, -73.9785, 'M', ''], ['Murray Hill', 40.7480, -73.9785, 'M', ''],
    ['Koreatown', 40.7477, -73.9868, 'M', 'k town|ktown'], ['Herald Square', 40.7497, -73.9877, 'M', 'macys|macy s'], ['Penn Station', 40.7505, -73.9934, 'M', 'madison square garden|msg|moynihan'],
    ['Hudson Yards', 40.7540, -74.0020, 'M', ''], ['Garment District', 40.7535, -73.9905, 'M', ''], ['Bryant Park', 40.7536, -73.9832, 'M', ''],
    ['Times Square', 40.7580, -73.9855, 'M', 'theater district'], ['Port Authority', 40.7570, -73.9900, 'M', ''], ['Grand Central', 40.7527, -73.9772, 'M', 'grand central terminal'],
    ["Hell's Kitchen", 40.7630, -73.9920, 'M', 'hells kitchen|clinton'], ['Midtown', 40.7560, -73.9800, 'M', 'midtown manhattan'], ['Midtown East', 40.7545, -73.9710, 'M', ''],
    ['Midtown West', 40.7610, -73.9850, 'M', ''], ['Rockefeller Center', 40.7587, -73.9787, 'M', ''], ['Turtle Bay', 40.7535, -73.9685, 'M', 'united nations'],
    ['Sutton Place', 40.7580, -73.9615, 'M', ''], ['Columbus Circle', 40.7681, -73.9819, 'M', ''], ['Lincoln Center', 40.7725, -73.9835, 'M', 'lincoln square'],
    ['Central Park', 40.7750, -73.9700, 'M', ''], ['Upper West Side', 40.7850, -73.9760, 'M', 'uws'], ['Upper East Side', 40.7736, -73.9590, 'M', 'ues|lenox hill'],
    ['Yorkville', 40.7765, -73.9500, 'M', ''], ['Carnegie Hill', 40.7845, -73.9550, 'M', ''], ['Roosevelt Island', 40.7600, -73.9510, 'M', ''],
    ['Morningside Heights', 40.8080, -73.9630, 'M', 'columbia university'], ['East Harlem', 40.7957, -73.9390, 'M', ''], ['Harlem', 40.8100, -73.9480, 'M', ''],
    ['Hamilton Heights', 40.8250, -73.9490, 'M', ''], ['Washington Heights', 40.8420, -73.9390, 'M', ''], ['Inwood', 40.8670, -73.9210, 'M', ''],
    ['DUMBO', 40.7033, -73.9890, 'B', ''], ['Brooklyn Heights', 40.6960, -73.9940, 'B', ''], ['Downtown Brooklyn', 40.6925, -73.9870, 'B', 'metrotech'],
    ['Cobble Hill', 40.6865, -73.9960, 'B', ''], ['Boerum Hill', 40.6855, -73.9845, 'B', ''], ['Carroll Gardens', 40.6795, -73.9990, 'B', ''],
    ['Red Hook', 40.6750, -74.0090, 'B', ''], ['Gowanus', 40.6735, -73.9900, 'B', ''], ['Park Slope', 40.6720, -73.9770, 'B', ''],
    ['Barclays Center', 40.6826, -73.9754, 'B', 'atlantic terminal'], ['Prospect Park', 40.6602, -73.9690, 'B', ''], ['Prospect Heights', 40.6770, -73.9680, 'B', ''],
    ['Fort Greene', 40.6890, -73.9740, 'B', ''], ['Clinton Hill', 40.6890, -73.9650, 'B', ''], ['Crown Heights', 40.6690, -73.9440, 'B', ''],
    ['Bedford-Stuyvesant', 40.6870, -73.9420, 'B', 'bed stuy|bedford stuyvesant'], ['Bushwick', 40.6950, -73.9180, 'B', ''], ['Williamsburg', 40.7130, -73.9570, 'B', ''],
    ['Greenpoint', 40.7300, -73.9540, 'B', ''], ['Sunset Park', 40.6480, -74.0080, 'B', 'industry city'], ['Bay Ridge', 40.6260, -74.0300, 'B', ''],
    ['Flatbush', 40.6410, -73.9600, 'B', ''], ['Bensonhurst', 40.6110, -73.9930, 'B', ''], ['Sheepshead Bay', 40.5870, -73.9540, 'B', ''], ['Coney Island', 40.5760, -73.9800, 'B', ''],
    ['Long Island City', 40.7450, -73.9490, 'Q', 'lic|hunters point|court square'], ['Astoria', 40.7650, -73.9230, 'Q', ''], ['Sunnyside', 40.7430, -73.9200, 'Q', ''],
    ['Woodside', 40.7450, -73.9030, 'Q', ''], ['Jackson Heights', 40.7510, -73.8830, 'Q', ''], ['Elmhurst', 40.7380, -73.8800, 'Q', ''], ['Corona', 40.7470, -73.8600, 'Q', ''],
    ['Flushing', 40.7600, -73.8300, 'Q', 'citi field'], ['Forest Hills', 40.7200, -73.8450, 'Q', ''], ['Rego Park', 40.7260, -73.8620, 'Q', ''], ['Ridgewood', 40.7040, -73.9020, 'Q', ''],
    ['Jamaica', 40.7020, -73.8000, 'Q', ''], ['LaGuardia Airport', 40.7740, -73.8740, 'Q', 'laguardia|lga'], ['JFK Airport', 40.6450, -73.7850, 'Q', 'jfk'],
    ['Mott Haven', 40.8090, -73.9230, 'X', ''], ['Yankee Stadium', 40.8296, -73.9262, 'X', ''], ['Fordham', 40.8610, -73.8900, 'X', ''], ['Belmont', 40.8550, -73.8860, 'X', 'arthur avenue'], ['Riverdale', 40.8950, -73.9110, 'X', ''],
    ['St. George', 40.6430, -74.0760, 'S', 'st george|staten island'],
    ['Hoboken', 40.7440, -74.0280, 'J', ''], ['Jersey City', 40.7190, -74.0430, 'J', 'exchange place|grove street'], ['Weehawken', 40.7690, -74.0200, 'J', ''], ['Newark', 40.7350, -74.1700, 'J', 'newark penn'],
    ['Newark Airport', 40.6900, -74.1770, 'J', 'ewr'], ['Montclair', 40.8250, -74.2090, 'J', ''], ['Morristown', 40.7970, -74.4810, 'J', ''], ['Parsippany', 40.8580, -74.4260, 'J', ''],
    ['Summit', 40.7160, -74.3570, 'J', 'summit nj'], ['Bernardsville', 40.7190, -74.5690, 'J', ''], ['Princeton', 40.3570, -74.6670, 'J', ''],
    ['White Plains', 41.0340, -73.7630, 'J', ''], ['Yonkers', 40.9350, -73.9020, 'J', ''], ['Stamford', 41.0530, -73.5390, 'J', ''],
  ].map(([name, lat, lng, area, also]) => ({ name, lat, lng, area, keys: [name, ...also.split('|').filter(Boolean)].map(clean) }));

  const ZIPS = { 10001: 'Penn Station', 10002: 'Lower East Side', 10003: 'East Village', 10004: 'Financial District', 10005: 'Financial District', 10006: 'Financial District', 10007: 'City Hall', 10009: 'East Village', 10010: 'Gramercy', 10011: 'Chelsea', 10012: 'SoHo', 10013: 'Tribeca', 10014: 'West Village', 10016: 'Murray Hill', 10017: 'Grand Central', 10018: 'Garment District', 10019: 'Midtown West', 10020: 'Rockefeller Center', 10021: 'Upper East Side', 10022: 'Midtown East', 10023: 'Lincoln Center', 10024: 'Upper West Side', 10025: 'Upper West Side', 10026: 'Harlem', 10027: 'Morningside Heights', 10028: 'Yorkville', 10029: 'East Harlem', 10030: 'Harlem', 10031: 'Hamilton Heights', 10032: 'Washington Heights', 10033: 'Washington Heights', 10034: 'Inwood', 10035: 'East Harlem', 10036: 'Times Square', 10038: 'Seaport', 10044: 'Roosevelt Island', 10065: 'Upper East Side', 10075: 'Upper East Side', 10128: 'Carnegie Hill', 10280: 'Battery Park City', 10282: 'Battery Park City', 11101: 'Long Island City', 11201: 'Brooklyn Heights', 11205: 'Fort Greene', 11206: 'Williamsburg', 11211: 'Williamsburg', 11249: 'Williamsburg', 11215: 'Park Slope', 11217: 'Boerum Hill', 11222: 'Greenpoint', 11231: 'Carroll Gardens', 11238: 'Prospect Heights' };

  function clean(s) { return String(s || '').toLowerCase().replace(/['’]/g, '').replace(/[^a-z0-9&]+/g, ' ').trim(); }

  // Metres west of Fifth Avenue
  const AVE = { '1st': -1000, first: -1000, '2nd': -800, second: -800, '3rd': -600, third: -600, lexington: -450, lex: -450, park: -300, madison: -150, '5th': 0, fifth: 0, '6th': 280, sixth: 280, americas: 280, '7th': 550, seventh: 550, '8th': 815, eighth: 815, '9th': 1070, ninth: 1070, columbus: 1070, '10th': 1320, tenth: 1320, amsterdam: 1320, '11th': 1570, eleventh: 1570, 'west end': 1570, york: -1200 };
  // Manhattan's old house-number rule: drop the last digit, halve, add this
  const KEY = { '1st': 3, first: 3, '2nd': 3, second: 3, '3rd': 10, third: 10, lexington: 22, lex: 22, park: 35, madison: 26, '6th': -12, sixth: -12, '7th': 12, seventh: 12, '8th': 10, eighth: 10, '9th': 13, ninth: 13, '10th': 14, tenth: 14, '11th': 15, eleventh: 15, columbus: 60, amsterdam: 60, 'west end': 60, york: 4 };
  const AVES = Object.keys(AVE).sort((a, b) => b.length - a.length).join('|');
  const broadway = s => { const p = [[8, -150], [14, -150], [23, 0], [34, 280], [45, 550], [59, 815], [72, 1200], [110, 1400]]; for (let i = 1; i < p.length; i++) if (s <= p[i][0]) { const [a, x] = p[i - 1], [b, y] = p[i]; return x + (y - x) * Math.max(0, (s - a) / (b - a)); } return 1400; };
  const grid = (street, west, name) => street >= 8 && street <= 155 ? { name, lat: 40.7536 + (street - 42) * .000637 + west * .00000466, lng: -73.9808 + (street - 42) * .00046 - west * .0000112, area: 'M' } : null;

  function street(text) {
    const t = clean(text);
    if (/\b(brooklyn|queens|bronx|staten|nj|jersey|hoboken|newark|astoria|long island|11\d{3})\b/.test(t)) return null;
    const label = String(text).split(',')[0].trim();
    const st = t.match(/\b(?:(\d{1,3}) )?(?:(w|west|e|east) )?(\d{1,3})(?:st|nd|rd|th) (?:st|street)\b/);
    const ave = t.match(new RegExp('\\b(?:(\\d{1,4}) )?(' + AVES + ') (?:ave|av|avenue)\\b')) || t.match(/\b(?:(\d{1,4}) )?(broadway)\b/);
    const west = ave && (s => ave[2] === 'broadway' ? broadway(s) : AVE[ave[2]]);
    if (st && ave) return grid(+st[3], west(+st[3]), label);
    if (st) {
      const n = +(st[1] || 150), w = /^w/.test(st[2] || 'w');
      return grid(+st[3], w ? n * 2.7 : -Math.min(1200, n * 2.9), label);
    }
    if (ave && ave[1]) {
      const n = +ave[1], half = Math.floor(n / 10) / 2, a = ave[2];
      const s = a === 'broadway' ? half - 30 : a === '5th' || a === 'fifth' ? half + (n <= 200 ? 13 : n <= 400 ? 16 : n <= 600 ? 18 : 20) : half + KEY[a];
      return grid(Math.round(s), west(s), label);
    }
    return null;
  }

  // Longest place name found inside the text
  function named(text) {
    const t = ' ' + clean(text) + ' '; let best = null, len = 0, key = '';
    for (const p of LIST) for (const k of p.keys) if (k.length > len && t.includes(' ' + k + ' ')) { best = p; len = k.length; key = k; }
    return best && { place: { name: best.name, lat: best.lat, lng: best.lng, area: best.area }, key };
  }

  function find(text) {
    if (!text || /^https?:/i.test(text.trim())) return null;
    const g = street(text); if (g) return g;
    const n = named(text); if (n) return n.place;
    const z = String(text).match(/\b1[01]\d{3}\b/); if (z && ZIPS[z[0]]) return find(ZIPS[z[0]]);
    return null;
  }

  root.Places = { LIST, find, named, clean, street };
})(typeof module === 'object' ? module.exports : window);
