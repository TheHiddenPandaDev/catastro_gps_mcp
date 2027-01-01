# Changelog

## 2.8.1 (2027-01-01)

- `get_units` splits the area of each Spanish unit: `private_area_m2`, `common_area_m2` and `parts` with the area by use (dwelling, garage,
  storage). Not in the Basque Country and Navarre, whose open data do not carry it.

## 2.8.0 (2026-12-31)

- New `get_declared_crops`, from the Growth plan: what is grown on one parcel, as farmers declared it in the last published year, with the
  hectares inside the parcel, its share, the official code and name, irrigation and SIGPAC enclosures in Spain, and organic farming where it
  is published. 17 countries. 1 unit, 0 when nothing was declared. A Free account can try it.
- `start_batch` accepts the layer `declared-crops`.
- `search_fields` gives the crops of Czechia, and no longer only its land use.

## 2.7.0 (2026-12-30)

- **10 free tries of the paid tools.** A Free account can call buildings, planning, risks, energy certificates, past weather, crop history,
  building permits, companies, electricity grid, EUDR plots and the searches by filters, area and crop. Ten tries in total, they cost no
  units, and the tool descriptions say so. Prices and batches still need a paid plan.
- The `quota` object carries `free_tries_used` and `free_tries_limit`. After the tenth try the answer is `KEY_TRIAL_001`, with the plan that
  includes the tool.

## 2.6.1 (2026-12-29)

- Denmark has address search again: `search_address`, `start_batch` and `get_risks_at_address`, now in 24 countries.

## 2.6.0 (2026-12-29)

- New `get_risks_at_address`, from the Startup plan: flood, sea flooding, wildfire, ground motion, earthquake, drought, water stress, frost and heat of the parcel at a postal address, in 23 countries. The levels describe today's hazard, not climate scenarios for the future. When no parcel has that exact number, the answer costs nothing and brings the closest addresses.
- New `start_batch` and `get_batch`, from the Startup plan: up to 100 parcels at once, by reference or by postal address, with the layers of data you choose. `get_batch` gives the progress, a summary and each row, or the CSV and GeoJSON files, and is free.
- Every tool has annotations: a short title and whether it only reads. `start_batch` is the only one that does not.
- The remote server asks for the key in a header, `Authorization: Bearer` or `X-API-Key`. A key in the URL still works for the clients that already use it.
- A batch that does not fit in the month (`BAT_015`), a key without an organisation (`BAT_016`) and the monthly limit of different parcels (`KEY_LAYER_001`) keep the explanation of the API: they were told as too many requests or as an invalid key.
- The descriptions of `get_buildings`, `get_electricity_grid` and `get_eudr_plot` state the coverage of the API: 25 countries, and the farm blocks of Sweden.
- The remote server has OAuth sign-in: connect with the URL alone and paste your API key on our page. It follows the MCP
  authorization specification of 2026-07-28: client ID metadata documents and dynamic registration, PKCE S256, tokens of
  one hour, refresh tokens of 90 days that change with every use, and revocation. The key in a header works as before.
- `search_address` offers the 24 countries where the API finds addresses. Switzerland, Liechtenstein and Denmark are out of its list: the API does not search addresses there. Danish parcels still answer by reference and by coordinates.
- A request to a malformed path such as `//` gets a 404. It used to stop the remote server.

## 2.5.1 (2026-12-28)

- Switzerland and Liechtenstein are no longer available: the licence of their cadastral map only covers our own website and app. A parcel there answers `422`, not charged. The weather and the electricity grid of a point still answer in both. The connector has 25 full cadastres, and part of Sweden and Scotland.

## 2.5.0 (2026-12-28)

- New `get_building_permits`, from the Growth plan: the building permits, prior declarations, land developments and demolitions granted in France since 2013, on a parcel and around it or around a point, with the works, homes, floor area, state, address and the company that applied. 1 unit for up to 20 permits.
- `get_crop_history`, `get_electricity_grid`, `get_eudr_plot`, `get_parcel_companies`, `search_parcels`, `search_fields` and `search_area` now need the Growth plan. Prices and units do not change.

## 2.4.0 (2026-12-28)

- New `get_crop_history`, from the Startup plan: what farmers declared on a parcel each year, with the area of each crop, how often each one came back and since when the land is permanent grassland. Austria, Belgium (Wallonia), France with its overseas territories and Sweden since 2015, Finland since 2021 and Portugal since 2023. 1 unit for the whole history.
- `get_terrain` and `get_ground_motion` need only the reference in every country, Croatia included. `latitude` and `longitude` are optional.
- `search_area` covers Luxembourg.
- `search_address` reads a German, Austrian or Luxembourg parcel as deeds write it («Gemarkung … Flur … Flurstück …»).
- The manifest states the coverage of the API: 27 full cadastres, and partial in Sweden and Scotland.

## 2.3.1 (2026-12-25)

- Sweden answers with its official farm blocks (Jordbruksverket, `SEJB…`), by point or by reference: the licence of the Swedish cadastre does not cover the API. The coverage is now 27 full cadastres, and partial in Sweden and Scotland.

## 2.3.0 (2026-12-25)

Twelve new tools. They need a paid plan: with a lower one they answer `KEY_PLAN_001` with the plan they need, and nothing is charged.

From the Developer plan:

- `get_land_value`: official land value per m² of each price zone a parcel touches in nine German states, and the average price and rent of farmland of the region in the other countries.
- `get_nearby_sales`: what properties sold for around a parcel or a point in France, Latvia and Poland. Medians and quartiles by kind of property and year; never a single sale, and no prices for groups of fewer than 5 sales.

From the Startup plan:

- `get_buildings`: buildings on a parcel, with use, height, floors, year, dwellings and floor area. It tells what is not in the register, what is calculated and what comes from maps made by their users.
- `get_planning`: planning zones of a parcel or a point, with the share in each one, the building limits where they are published, and the official document.
- `get_energy_certificates`: energy certificates of a parcel, a building or a dwelling in Spain, France, Latvia and Piedmont.
- `get_past_weather`: weather of a finished day or of a period of up to 31 days, as the closest official stations measured it, with a model estimate apart.
- `get_electricity_grid`: nearest substations and lines, whether a line crosses the parcel, and the nearest substation with free capacity in Spain and Denmark.
- `get_eudr_plot`: geolocation file and tree loss of a plot for the EU Deforestation Regulation. 5 units.
- `search_parcels`: Spanish parcels by filters. It counts first and lists 5 parcels unless you ask for more, because each one costs 5 units.
- `search_fields`: fields by declared crop around a point or in a rectangle.
- `search_area`: every parcel inside a circle, a rectangle or a polygon.
- `get_parcel_companies`: companies and public bodies with a right on a French parcel.

Long lists are cut and the answer says how many entries were left out. The `attribution`, the `notice` and the `sources` always travel with the data. An argument that does not exist is refused instead of ignored.

Changes in the tools that were already there:

- `get_solar_potential` and `get_investment_score` take every country with cadastral references, and `get_agriculture` also AT, NL, CZ and PL.
- `get_solar_potential` adds `potential_kwp`, `mounting` and `note`.
- `get_investment_score` adds `capped_by_flood_risk`. `risk` now says how much risk there is, so `low` is good, and `not_available` is only for a factor without data.
- `get_market_data` describes what the API prices today: any rural parcel in Spain, whatever is built on it.
- `search_address` adds `cadastre_address`.
- `KEY_PLAN_001` passes on the sentence of the API with the plan it needs, and tells the agent not to call again.
- The default timeout goes from 20 to 30 seconds, because the new functions read several official sources.
- README, manifest and registry entry state the coverage like the website: the official cadastre of 28 European countries, and partial in Scotland.

## 2.2.3 (2026-11-18)

- Sweden is a full cadastre, by reference and by coordinates (Lantmäteriet, Fastighetsindelning Direkt).

## 2.2.2 (2026-11-16)

- One version everywhere: npm, the official registry and `serverInfo.version` of the remote server all report 2.2.2. The registry entry 2.2.1 pointed at npm 2.2.0, so `tools/list` and the registry disagreed.

- Remote server at `https://mcp.parcelgps.com/mcp` (Streamable HTTP, stateless): nothing to install. Each request runs on the caller's own key, taken from `Authorization: Bearer`, `X-API-Key` or `?api_key=` for clients that only take a URL; never on a server key. `server.json` declares it under `remotes`.
- Without a key the remote server still answers `initialize` and `tools/list`, so directories and connector setups can show the tools; any tool call without a key gets 401 with the link to a free key.
- The remote server calls the API as `catastro-gps-mcp-remote/<version>`, so its traffic is counted apart from the npm server.
- `build/sse.js` is gone: the remote server replaces the SSE transport, which was never deployed.

## 2.2.0 (2026-10-23)

- New `get_parcel_sigpac`: every SIGPAC enclosure of a Spanish parcel (ES, PV, NA) from `GET /v1/parcels/{ref}/sigpac`: SIGPAC parcel key, `match`, `land_use_code`, `land_use` in `lang`, `crop_code`, `use_class`, `area_ha`, `irrigation_pct`, `mean_slope_pct`, `altitude_m`, `pasture_eligibility_pct`, `cap_region` (null when SIGPAC does not apply them), `incidents`, attribution and licence, outline with `include_geometry`. `SIG_001` (SIGPAC down) is explained as retryable and not charged.
- `get_parcel_subparcels` states its real coverage: Spain, Austria, Germany, Czechia, the Netherlands, France, Portugal, Sweden, Switzerland, Finland, Belgium, Ireland, Slovenia, Estonia and Greece.

## 2.1.0 (2026-10-21)

- New `get_parcel_subparcels`: every crop or land-use subparcel (`crop_code`, `crop` in `lang`, `crop_original`, `area_m2`, `kind`, `use_class`, `intensity`, `land_type`, `land_class`, `source`, outline with `include_geometry`). Spain (foral territories included), Austria, Estonia and Greece. `SUB_001` (source down) is explained as retryable and not charged.
- New `get_crop_catalog` (free, no quota): crop codes with names in 10 languages, filterable by `code` or `source`.
- New `get_neighbors`: adjoining parcels with reference and centre point.
- New `list_provinces`, `list_municipalities`, `list_streets`: the Spanish cadastre lists.
- `get_parcel` takes `lang` and returns `subparcel_count` and `crop_summary` (the API no longer embeds subparcels in the parcel).
- `get_market_data` returns `zone_prices` for Spanish parcels: official province prices for housing (€/m²) and farmland (€/ha).

## 2.0.0 (2026-10-20)

- Every tool calls the English v1 API (`/v1/parcels/...`, `/v1/search/...`, `/v1/resolve`) instead of the legacy `/api/...` routes, which answer in Spanish field names and are now deprecated.
- Breaking: `get_parcel`, `search_address` and `get_units` return `region` instead of `province`; `get_parcel` by coordinates also returns `parcel_reference`.
- Breaking: the nested blocks passed through from the API are English camelCase: `get_agriculture.agriculture` (`landUse`, `mainCrop`, `ndvi.cropHealth`, `cropPrice`...), `get_terrain.relief`/`protected_areas`/`climate` (`meanPct`, `overlapPct`...) and `get_ground_motion.ground_motion` (`meanMmYear`...).
- `get_investment_score` ratings are English: `excellent`, `good`, `moderate`, `low`, `very_low`, `no_data`; risk and opportunity factors are English sentences.
- `get_boundaries` returns GeoJSON for every country (the `outline_lat_lng` ring of non-Spanish parcels is gone; use `get_parcel` for it).
- Errors read the v1 `{code, message, details}` body; the legacy `{error, data}` body is still understood.

## 1.3.2 (2026-10-06)

- Coverage stated the same way as on the website, including the Basque Country and Navarre foral cadastres.

## 1.3.1 (2026-10-05)

- Coverage stated the same way in README, package.json, manifest.json, server.json and the `get_parcel` description.

## 1.3.0 (2026-10-05)

- `search_address` now uses `GET /api/search/address/candidates`: ranked candidates with confidence in Spain and other European countries (`country`, `limit`), instead of the live Spanish street index only. Sweden and Croatia answer `CNV_COVERAGE`.
- New `get_units`: every unit of a Spanish building (ES, PV, NA) with stair, floor, door, use, area, participation and year, page by page with `cursor`. Costs one quota unit per unit served.
- New `resolve_reference`: free classification of a text as reference, coordinates or place name per country (`GET /api/resolve`).
- `get_terrain` returns the ERA5-Land `climate` block. `get_terrain` and `get_ground_motion` accept every reference country except Croatia, with `latitude`/`longitude` outside ES, PV, NA, PT, FR, IT and DE.
- Every result carries a `quota` object from its own response: monthly quota, prepaid overage balance, units the balance still covers, per-minute headroom and the per-finca cap on `get_units`.
- `KEY_AUTH_004` says whether to top up the prepaid balance or upgrade; `KEY_RATE_002` says how many seconds to wait.
- Fixed: the per-minute limiter was read as the monthly quota when `X-Quota-Limit` was missing; `compare_parcels` description now says it costs one unit per parcel found.
- Directory metadata (server.json, manifest.json, smithery.yaml) at 1.3.0 with the 13 tools.

## 1.2.2

- `get_ground_motion` (Copernicus EGMS) and `get_terrain` (Copernicus DEM, Natura 2000).
