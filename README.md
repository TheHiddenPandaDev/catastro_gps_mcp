# Catastro GPS MCP server

<!-- mcp-name: com.parcelgps/catastro-gps -->

Official cadastral parcels for AI agents from the **full cadastre of 25 European countries (including the Basque Country and Navarre foral cadastres)**, with one API key, by cadastral reference and by coordinates. Partial coverage in Sweden (its official farm blocks) and in the United Kingdom (Scotland only, by coordinates). Every parcel names its official source and licence in `source`.

Ask your agent for a parcel by its cadastral reference, by a point on the map or by a postal address. It gets back the reference, location, area, land use and the parcel outline; it can list every dwelling of a Spanish building, read relief, protected areas, climate normals and satellite ground motion, estimate solar and agricultural potential, and score and compare parcels.

With a paid plan it also reads the buildings on a parcel, what may be built there, its energy certificates, its natural risks, the weather of any past day, the crops of every year since 2015, the electricity grid around it, its official land value and what nearby properties sold for. It checks a plot for the EU Deforestation Regulation, finds Spanish parcels by filters, fields by crop and every parcel inside an area, and tells which companies hold a French parcel. A list of up to 100 parcels goes in one batch.

- **25 full cadastres plus Sweden's farm blocks and Scotland, one call shape.** `ES`, `PT`, `FR`, `IT`, `DE`, `PL`, `NL`, `BE`... and the two Spanish foral cadastres (`PV`, `NA`) that the central Catastro does not serve.
- **The country is optional.** It is detected from the reference format or from the point. When bare digits fit several countries the API says so (`CNV_AMBIGUOUS`) and `resolve_reference` tells you which ones, for free.
- **Postal addresses too.** `"Calle Gran Via 31, Madrid"`, `"8 boulevard du Port, Amiens"` or `"Damrak 1, 1012 LG Amsterdam"` become ranked parcels.
- **Buildings, not only plots.** `get_units` lists every dwelling, shop and garage of a Spanish building with floor, door, area and participation coefficient.
- **Short answers.** Long lists are cut, and the answer says how many entries were left out.
- **Your quota in every answer.** Each result carries the monthly quota left, the prepaid balance and the per-minute headroom.
- **Free tier for good.** 25 calls a month at no cost, no card. Failed lookups are not charged.

Get a key at **[parcelgps.com/developers](https://www.parcelgps.com/developers)**.

## Install

### Remote server, nothing to install

The server runs at **`https://mcp.parcelgps.com/mcp`** (Streamable HTTP). Every tool call runs on your own key, so it
counts against your own quota. Listing the tools needs no key.

There are two ways in: sign in (OAuth) or send your key in a header.

**Claude, on the web, desktop and mobile: sign in**

1. In [Connectors](https://claude.ai/customize/connectors) choose **Add**, then **Add custom connector**, and enter
   `https://mcp.parcelgps.com/mcp`.
2. The first time Claude looks up a parcel it opens our page. Paste your API key and press **Connect**.

Any other client with OAuth works the same way, with the URL and no header. In Claude Code:
`claude mcp add --transport http parcel-gps https://mcp.parcelgps.com/mcp`, and `/mcp` to sign in. The app never sees your
key: it gets a token that lasts an hour and renews itself. To close every sign-in at once, revoke the key in
[your account](https://parcelgps.com/app/developer).

**Claude Code, with the key in a header**

```bash
claude mcp add --transport http parcel-gps https://mcp.parcelgps.com/mcp --header "Authorization: Bearer pk_live_your_key_here"
```

**Cursor, VS Code, Windsurf** (`mcp.json`)

```json
{
  "mcpServers": {
    "parcel-gps": {
      "url": "https://mcp.parcelgps.com/mcp",
      "headers": { "Authorization": "Bearer pk_live_your_key_here" }
    }
  }
}
```

**Any other client**: send your key in a header, `Authorization: Bearer pk_live_your_key_here` or
`X-API-Key: pk_live_your_key_here`. If your client cannot send headers, run the npm package below: the key stays in its
environment. Keep the key out of the URL, because URLs end up in logs and histories.

### Claude Desktop

```json
{
  "mcpServers": {
    "catastro-gps": {
      "command": "npx",
      "args": ["-y", "catastro-gps-mcp"],
      "env": { "CATASTROGPS_API_KEY": "pk_live_your_key_here" }
    }
  }
}
```

### Claude Code

```bash
claude mcp add catastro-gps --env CATASTROGPS_API_KEY=pk_live_your_key_here -- npx -y catastro-gps-mcp
```

### Cursor, Windsurf, VS Code and other MCP clients

Use the same `npx -y catastro-gps-mcp` command with `CATASTROGPS_API_KEY` in the environment.

## Tools

### In every plan

| Tool | What it does | Countries |
|------|--------------|-----------|
| `get_parcel` | Parcel by cadastral reference **or** WGS84 coordinates: reference, location, address, municipality, area, land use, outline, number of crop subparcels and a crop summary (`lang` for crop names) | All 25, Basque Country and Navarre included, Sweden by farm blocks, and Scotland by coordinates |
| `search_address` | Postal address in free text to ranked parcels, with confidence and whether the number and municipality match | ES (with PV and NA entrances) and FR, IT, DE, AT, NL, BE, PL, CZ, NO, FI, EE, LV, LT, SI, SK, BG, GR, CY, LU, IS, IE, UK, PT |
| `get_units` | Every unit (dwelling, shop, garage, storage) of a Spanish building: stair, floor, door, use, area (own, common and by use), participation, year. Paginated, 200 per page | ES, PV, NA |
| `resolve_reference` | Free, no quota: is this text a reference, coordinates or a place name, and of which country | All |
| `get_parcel_subparcels` | Every crop or land-use part of the parcel: crop code, crop name in 10 languages, original label, area, land-use class, source and (optionally) outline. A source failure is `SUB_001`, not charged | ES (with Bizkaia, Álava, Navarre, Gipuzkoa), AT, DE, CZ, NL, FR, PT, SE, FI, BE, IE, SI, EE, GR |
| `get_parcel_sigpac` | Every SIGPAC enclosure (recinto) of a Spanish parcel: land-use code and name in 10 languages, area in ha, irrigation coefficient, slope, altitude, CAP pasture eligibility and region, incidents and (optionally) outline. Cite "Fuente: FEGA — SIGPAC". A SIGPAC failure is `SIG_001`, not charged | ES, PV, NA |
| `get_crop_catalog` | Free, no quota: every crop code with its name in the chosen language and its land-use class | All crop catalogues |
| `get_neighbors` | Parcels that touch or surround the parcel (up to 60) with reference and centre point | ES from the cadastre; elsewhere from our own copy (`supported: false` when not) |
| `list_provinces`, `list_municipalities`, `list_streets` | Spanish cadastre provinces, municipalities (with INE code) and streets of a municipality | ES (common territory) |
| `get_boundaries` | Parcel outline as GeoJSON / `[lat, lng]` ring, centroid and area | Every country by reference |
| `get_terrain` | Relief over the parcel outline (Copernicus DEM GLO-30), Natura 2000 / protected areas (EEA) and ERA5-Land climate normals with the recent change | Every country by reference |
| `get_ground_motion` | Ground motion measured by satellite (Copernicus EGMS, 2020-2024): subsidence or uplift in mm/year, fastest-sinking cell, east-west motion, yearly displacement; says so when there are no radar reflectors | Same as `get_terrain` |
| `get_solar_potential` | Photovoltaic estimate: installation of the figures and largest one that fits, roof or ground, kWh/year, savings, payback, CO2, tilt | Every country by reference |
| `get_agriculture` | Land use, main crop, NDVI and nitrate vulnerable zone (SIGPAC detail in Spain); a reference crop price with a paid plan | ES, PV, NA, PT, FR, IT, DE, AT, NL, CZ, PL |
| `get_investment_score` | Score 0-100 with a rating and qualitative factor levels (high / medium / low / not available) | Every country by reference |
| `compare_parcels` | Two or three parcels side by side: location, solar, agriculture, score | ES, PT, FR, IT, DE (not PV or NA) |

### From the Developer, the Startup or the Growth plan

**A Free account has 10 free tries of the Startup and Growth tools**, in total and without spending its monthly calls. Not included: the tools
with prices (Developer plan) and the batches. The `quota` of each answer says how many are used; after the tenth, `KEY_TRIAL_001`. In any
other case a lower plan answers `KEY_PLAN_001` with the plan it needs, and nothing is charged.

| Tool | What it does | Countries | Plan | Units |
|------|--------------|-----------|------|-------|
| `get_market_data` | Price of rural land: by crop and by province. Never individual sales or housing figures | ES, PV, NA | Developer | 1 |
| `get_value_history` | Area and land-use snapshots of the parcel over time | ES, PV, NA, PT, FR, IT, DE, AT | Developer | 1 |
| `get_land_value` | Official land value per m² of each price zone the parcel touches (Germany), or average price and rent of farmland in the region (the other countries) | DE in nine states; farmland in the other countries, except CH, CY, IS, LI and UK | Developer | 1 |
| `get_nearby_sales` | What properties sold for around a parcel or a point: medians and quartiles by kind of property and year. Totals only, never a single sale | FR, LV, PL | Developer | 1 |
| `get_buildings` | Buildings on the parcel: use, height, floors, year, dwellings, floor area, and which ones are not in the register | Every country by reference | Startup | 1 |
| `get_planning` | Planning zones the parcel touches, with the share in each one, the class of the land, the plan and its official document. Building limits where they are published as data | ES, PV, NA, FR, BE, NL, LU, IE, DK, EE, LT, AT, CY; in part DE, IT, CZ, FI and LV | Startup | 1 |
| `get_energy_certificates` | Energy certificates of a parcel, a building or a dwelling: letters, consumption, emissions, dates | ES (12 regions), PV, NA, FR since July 2021, LV since 2013, IT (Piedmont) | Startup | 1 |
| `get_risks_at_address` | Natural risks of the parcel at a postal address: flood, sea flooding, wildfire, ground motion, earthquake, drought, water stress, frost and heat, each with a level and a sentence. When no parcel has that exact number, the closest addresses, not charged | 24 countries with address search: ES with PV and NA, FR, IT, DE, AT, NL, BE, PL, CZ, NO, FI, EE, LV, LT, SI, SK, BG, GR, CY, LU, IS, IE, PT | Startup | 1 |
| `start_batch` | Sends up to 100 references or postal addresses at once, with the layers you choose (20: the parcel, risks, soil, planning, sales, weather...), and gives a `batch_id` | Every country by reference; addresses in the same 23 | Startup; Growth for the layers `grid`, `crop-history`, `building-permits`, `eudr` and `companies` | Each row pays for its layers and for finding its address |
| `get_batch` | Progress of a batch, how many parcels have each level, and the data of each row; or its CSV table or GeoJSON file | Same as `start_batch` | Startup | Free |
| `get_past_weather` | Rain, strongest gust, temperatures and snow of a finished day or a period of up to 31 days, as the closest official stations measured them, and a model estimate apart | Every country, and Scotland by point. Measured in AT, BE, CH, CZ, DE, DK, EE, FI, FR, IS, LI, LU, LV, NL, NO, SE and Catalonia; estimated in the rest | Startup | 1 |
| `get_crop_history` | What farmers declared on the parcel each year for EU farm aid: main crop, every other one with its area, how often each came back, and since when it is permanent grassland | AT, BE (Wallonia), FR and SE since 2015, FI since 2021, PT since 2023 | Growth | 1 for the whole history |
| `get_declared_crops` | What is grown on the parcel: the crops declared for EU farm aid in the last published year, with hectares, share, official code and name, irrigation and SIGPAC enclosures (Spain) and organic farming | AT, BE, BG, CZ, DE (6 Länder), DK, ES, FI, FR, IE, LV, NL, PL, PT, SE, SI, SK | Growth | 1 |
| `get_building_permits` | Building permits, prior declarations, land developments and demolitions granted on the parcel and around it: works, homes, floor area, dates, state, address and the company that applied. Never a private person | FR since 2013 | Growth | 1 for up to 20 permits |
| `get_electricity_grid` | Nearest substations and power lines, whether a line crosses the parcel, and the nearest substation with free capacity | Every country by reference; free capacity in ES and DK | Growth | 1 |
| `get_eudr_plot` | Plot for the EU Deforestation Regulation: geolocation file and trees lost since 2021 | Every country by reference | Growth | 5 |
| `search_parcels` | Spanish parcels by use, year, dwellings, floors, areas, pool or crop, in a province, a municipality, a postcode or a circle | ES (not PV or NA) | Growth | 1 for the count + 5 per parcel listed |
| `search_fields` | Fields where farmers declared a crop, around a point or in a rectangle, with the total area of each crop | AT, BE, BG, CZ, DE (six states), DK, ES with PV and NA, FI, FR, IE, LV, NL, PL, PT, SE, SI, SK | Growth | 1 per field listed |
| `search_area` | Every parcel inside a circle, a rectangle or a polygon of up to 10 km², and how much of it lies inside | ES with PV and NA, FR, IT, PT, IE, AT, HR, LV, LU, DE (North Rhine-Westphalia, Brandenburg) | Growth | 1 per parcel listed |
| `get_parcel_companies` | Companies and public bodies with a right on a French parcel, with their SIREN. Never people | FR | Growth | 1 |

"Every country by reference" means the 25 countries with a full cadastre, and Sweden with the reference of a farm block (`SEJB…`): the licence of the Swedish cadastre does not cover the API. In Scotland a parcel is found by coordinates only.

## Quota, prepaid balance and limits

- Only successful answers with data spend quota: a not found, a validation error, `CNV_COVERAGE`, `CNV_AMBIGUOUS`, a 5xx and an answer without data (`available: false`) are free. `resolve_reference` and `get_crop_catalog` never spend; `get_parcel_subparcels` and `get_parcel_sigpac` are free when the parcel has none.
- Each successful call costs 1 unit, except `get_units` (one unit per unit served in the page, minimum 1), `compare_parcels` (one per parcel found), `get_eudr_plot` (5), the three searches (see the table: `limit` sets how much they may spend, and `units_spent` says what they spent) and `start_batch`.
- `start_batch` sets aside the most it can cost (`units_reserved`). When the batch ends, the rows that were not found and the layers without data are given back, and `get_batch` says what it really cost (`units_charged`). Sending the same list twice makes, and charges, two batches. `get_batch` never spends.
- `get_buildings`, `get_planning`, `get_energy_certificates`, `get_past_weather`, `get_crop_history`, `get_declared_crops`, `get_land_value`, `get_nearby_sales`, `get_parcel_companies`, `search_fields` and `search_area` are free when they find nothing.
- Every result carries a `quota` object read from that same response: `remaining`, `limit`, `resets_at`, `plan`, and when they apply `prepaid_overage`, `prepaid_balance_eur`, `overage_units_left`, `per_minute_remaining`, and on `get_units` with a contract per-finca cap `finca_cap` / `finca_cap_used`.
- When the monthly quota runs out the API does not cut you off if you have prepaid balance: each extra unit is paid from it (top up at [parcelgps.com/app/developer](https://parcelgps.com/app/developer)). With the quota used up and no balance the call fails with `KEY_AUTH_004` (HTTP 429, never 402) and the error says whether to top up or upgrade, and when the quota resets.
- A separate per-minute limit depends on the plan (Free 10, Developer 60, Startup 120, Growth 300 calls per minute; a global per-IP guard also applies). Going over it answers `KEY_RATE_002` with the seconds to wait.

### What the tools can and cannot tell

- **`get_market_data`** only prices rural land in Spain (Basque Country and Navarre included): any rural parcel, whatever is built on it. The figure is the price of the land; the buildings are not valued. It returns `crop_prices` (price per hectare for each crop group of the parcel, with the number of sales behind it) and `zone_prices.rural` (the province farmland price per hectare). An urban parcel, rural land without a price and any other country answer `MKT_001` with nothing charged.
- **`get_nearby_sales`** gives totals only: how many sales, the median and the quartiles. It never lists a sale or an address, and a group with fewer than 5 sales comes without prices.
- **`get_land_value`** in Germany is the value of a standard plot of the zone without buildings: a parcel that differs from it is worth more or less. In the other countries it is an average of the region, not the price of that parcel.
- **`get_planning`** is information: only the municipality can certify what may be built.
- **`get_energy_certificates`** reads the open registers: a dwelling without a certificate here may still have one.
- **`get_past_weather`** keeps two blocks apart. `measured` comes from official stations, with their name and distance. `estimated` comes from a model with cells of about 50 km: it is never a measurement, and its wind is an hourly mean, not a gust. Neither of them is an official certificate.
- **`get_building_permits`** has the permits that create homes or business floor area, land developments and demolitions. Refused and pending applications and small works are not published, and town halls report late when works start and end.
- **`get_risks_at_address`** describes today's hazard at that parcel. It has no climate scenarios for the future, and it is not an official certificate.
- **`start_batch`** needs the exact house number of an address, and its country. A row without a parcel is `not_found`, costs nothing and brings the closest addresses. For longer lists, up to 1,000 rows, use the REST API or an SDK.
- **`get_crop_history`** is what farmers declared, measured over the outline of the parcel. A year `notDeclared` means that nobody asked for farm aid for that land, not that nothing was grown. It is not an official certificate and never names anyone.
- **`get_eudr_plot`** is a satellite screening to help with the due diligence. The operator signs the statement and answers for it.
- **`get_investment_score`** looks at natural hazards, farming, nearby services, solar power and recent sales, each where there is official data for it. You get the score, the rating and qualitative factor levels, never the weights. `risk` says how much risk there is, so `low` is good.
- **`get_value_history`** starts the first time anyone looks the parcel up through Catastro GPS (at most one snapshot every 30 days). A parcel nobody has queried returns an empty list. It records area and land use; the official cadastral value is not recorded yet, so `cadastral_value_eur` is always `null` and `change_pct` is the change in area.
- **`compare_parcels`** fills area, land use and municipality only for Spanish parcels; for Portugal, France, Italy and Germany it returns the location, solar, agriculture and score. It does not include market prices. A parcel that is not found comes back with an error and the others are still compared.

## Coverage

What each code answers today (measured against production on 1 October 2026). "Partial" means the official source does not cover the whole territory.

| Code | Country / region | By reference | By coordinates | Address search | Notes |
|------|------------------|---|---|---|-------|
| `ES` | Spain (central Catastro) | yes | yes | yes | Buildings and dwellings with `get_units` |
| `PV` | Basque Country (Araba, Bizkaia, Gipuzkoa) | yes | yes | with `country: ES` | Foral cadastres; `get_units` without participation coefficient |
| `NA` | Navarre | yes | yes | with `country: ES` | Foral cadastre; `get_units` |
| `FR` | France | yes | yes | yes | |
| `IT` | Italy | yes | yes | yes | |
| `DE` | Germany | partial | partial | partial | 15 of 16 Lander: **not Bavaria** |
| `AT` | Austria | yes | yes | yes | |
| `NL` | Netherlands | yes | yes | yes | |
| `BE` | Belgium | yes | yes (slow source) | yes | |
| `PL` | Poland | yes | yes | yes | TERYT parcel IDs |
| `CZ` `NO` `FI` `EE` | Czechia, Norway, Finland, Estonia | yes | yes | yes | |
| `DK` | Denmark | yes | yes | yes | |
| `LT` `SI` `SK` `BG` | Lithuania, Slovenia, Slovakia, Bulgaria | yes | yes | yes | |
| `LU` `IS` | Luxembourg, Iceland | yes | yes | yes | |
| `CY` | Cyprus | yes | yes | yes, low confidence | Few house numbers mapped |
| `LV` | Latvia | with `country: LV` | yes | yes | |
| `GR` | Greece | with `country: GR` | yes | yes | |
| `PT` | Portugal | yes | partial | partial | The cadastre does not cover Lisbon, Porto or Coimbra; the DGT source is often down |
| `IE` | Ireland | with `country: IE` (SP_ID) | registered land | partial | Unregistered land answers `CNV_COVERAGE` (Tailte Éireann, CC BY 4.0) |
| `UK` | United Kingdom | no | Scotland only | Scotland only | England, Wales and Northern Ireland not yet |
| `HR` | Croatia | yes (`334553-6250/3` or `6250/3 k.o. Zabok`) | yes | no | Full DGU cadastre (Otvorena dozvola); a bare parcel number lists its cadastral municipalities |
| `SE` | Sweden | farm blocks (`SEJB61773462828`) | farm blocks | no | Jordbruksverket, jordbruksblock (CC BY 4.0) |

Hungary, Romania and the rest of Europe are not covered: a reference or point there answers `CNV_COVERAGE`. Data comes from each country's official cadastre or INSPIRE service (Spain from our copy of the Catastro), so availability follows theirs; when one is down the server answers `SERVICE_UNAVAILABLE`, which is free.

Official registry documents (Spanish *nota simple*, Italian *visura*, Portuguese *certidão permanente* and others) can be ordered at [catastrogps.es](https://www.catastrogps.es). They are not exposed through the API or this server yet.

## Showing the data

The data keeps the licence of the register it comes from, so the answers bring an `attribution` with it and, where they apply, a `notice` and the `sources` with their licence. **Whoever shows the data shows its `attribution`**, and the `notice` where there is one. The notice of the French sales also says that they must not be indexed by search engines nor used to identify people.

## Examples

Ask your agent:

> Find the cadastral parcel at Calle Mallorca 213, Barcelona, and give me its area and outline.

> List every flat of the building at Avenida Jose Rodriguez de la Borbolla 10, Dos Hermanas, with floor, door and area.

> Is the ground sinking under parcel 30024A16000286? Is it inside a Natura 2000 site?

> What is the parcel at 52.2297, 21.0122? What's its area?

> Look up the Polish parcel 146510_8.0502.1/3 and tell me its area.

> Compare the solar potential of these two rural parcels in Navarre and Portugal.

> Compare these three parcels in Spain, France and Italy and tell me which has the best investment score.

> What buildings stand on the Dutch parcel ZDK00-A-2605, and from which year are they?

> What have houses sold for around the French parcel 33529000CO0004 since 2023?

> How strong was the wind at the parcel 12050102300744 in Potsdam on 3 July 2025?

> Which is the nearest substation to the parcel 50154A50100100, and does a power line cross it?

> Has the plot 33529000CO0004 in France lost trees since 2021? Give me the file for the EUDR statement.

> How many apartment buildings of more than 20 dwellings built before 1980 are there in Zaragoza? Show me the five largest.

> Which vineyards of more than 2 hectares are there within 20 km of Logroño?

> What natural risks does the parcel at Calle Gloria 51, Santa Cruz de Mudela have?

> Here are the addresses of our 40 warehouses. Which ones are in a flood zone? Give me a table.

> Which company or public body holds the French parcel 33529000CO0025?

What a `get_parcel` call returns (shortened; values are illustrative):

```json
{
  "reference": "9872023VH5797S0001WX",
  "country": "ES",
  "latitude": 40.4165,
  "longitude": -3.7038,
  "address": "CL MAYOR 1",
  "municipality": "MADRID",
  "region": "MADRID",
  "area_m2": 512,
  "land_use": "Residencial",
  "outline_lat_lng": [[40.41662, -3.70391], [40.41671, -3.70362], "..."],
  "google_maps_url": "https://maps.google.com/?q=40.4165,-3.7038"
}
```

And a `get_past_weather` call for one day (shortened):

```json
{
  "reference": "12050102300744",
  "country": "DE",
  "from": "2025-07-03",
  "to": "2025-07-03",
  "measured": {
    "rain_mm": { "value": 0.5, "days_with_data": 1 },
    "max_gust_kmh": { "value": 49.3, "date": "2025-07-03", "station": "Potsdam", "days_with_data": 1 },
    "max_temperature_c": { "value": 26.1, "date": "2025-07-03", "station": "Potsdam", "days_with_data": 1 }
  },
  "estimated": {
    "max_hourly_wind_kmh": { "value": 30, "date": "2025-07-03", "days_with_data": 1 }
  },
  "stations": [
    { "name": "Potsdam", "distance_m": 2157, "altitude_m": 81, "measured": ["rain_mm", "max_gust_kmh", "max_temperature_c"] }
  ],
  "notice": "Measured values come from the closest official station that has each value...",
  "attribution": "Source: Deutscher Wetterdienst · Estimates obtained from the NASA Langley Research Center POWER Project..."
}
```

Every call goes to the English v1 REST API (`https://api.parcelgps.com/v1/...`), so nested blocks such as `agriculture`, `relief` or `ground_motion` use the same English camelCase field names as the [API docs](https://www.parcelgps.com/en/api/docs).

Errors come back as a code plus a sentence the agent can act on, for example:

```text
CNV_COVERAGE: That reference, address or point is in a country that is not covered yet.
SERVICE_UNAVAILABLE: The official cadastre for this country is not responding. Try again in a few minutes.
KEY_PLAN_001: This needs the Growth plan or a higher one: Electricity grid (substations, lines and free connection capacity). See https://parcelgps.com/developers#plans
KEY_AUTH_004: Monthly quota used up and prepaid balance empty: top up at https://parcelgps.com/app/developer (or upgrade at https://www.parcelgps.com/developers).
```

## Pricing

The same key works for this server, the REST API and the SDKs ([`catastrogps`](https://www.npmjs.com/package/catastrogps) on npm and PyPI).

| Plan | Price | Calls / month |
|------|-------|---------------|
| Free | €0, forever | 25 |
| Developer | €19 / month | 5,000 |
| Startup | €49 / month | 15,000 |
| Growth | €99 / month | 50,000 |
| Enterprise | Contact us | Custom |

Details and sign-up: [parcelgps.com/developers](https://www.parcelgps.com/developers).

## Configuration

| Variable | Required | Default | Description |
|----------|----------|---------|-------------|
| `CATASTROGPS_API_KEY` | Yes | | Your API key |
| `CATASTROGPS_TIMEOUT` | No | `30000` | Request timeout in ms. Official cadastres can be slow |
| `CATASTROGPS_API_URL` | No | `https://api.parcelgps.com` | API base URL |

The remote server (`node build/http.js`) takes each caller's key and has its own variables:

| Variable | Required | Default | Description |
|----------|----------|---------|-------------|
| `OAUTH_SECRET` | No | | Seals the OAuth codes and tokens. At least 32 bytes. Without it there is no OAuth sign-in, only keys in a header |
| `MCP_PUBLIC_URL` | No | `https://mcp.parcelgps.com` | Public address of the server, for the OAuth metadata |
| `MCP_PORT` | No | `3001` | Port |

## Development

```bash
npm install
npm run lint
npm test
npm run test:coverage
npm run build
CATASTROGPS_API_KEY=pk_live_xxx node build/index.js
node build/http.js
```

## License

MIT
