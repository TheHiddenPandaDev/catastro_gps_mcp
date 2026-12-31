# CatastroGPS — MCP Server (TypeScript)

Servidor MCP (Model Context Protocol) que expone datos catastrales europeos a agentes AI. TypeScript + Node.js.

## Docs del producto

Lee los docs en `../docs/` antes de implementar:

```
../docs/00-PRODUCT.md       → Qué es el producto, planes, pricing
../docs/01-ARCHITECTURE.md  → Decisiones globales de arquitectura
../docs/18-MCP-SERVER.md    → Spec completa de este MCP server
../docs/06-INTEGRATIONS.md  → API Catastro, integraciones externas
```

## Estructura del proyecto

```
mcp/
  src/
    index.ts                   → Entrypoint (stdio transport)
    server.ts                  → Setup del server MCP + registro de tools
    http.ts                    → Entrypoint remoto (Streamable HTTP, sin estado) — desplegado en Fly `parcelgps-mcp`
    remote.ts                  → Handler HTTP: clave del cliente (Bearer / X-API-Key) o token de OAuth, log por tool sin clave
    http-io.ts / url.ts        → Leer el cuerpo, responder JSON, leer una URL sin que reviente
    oauth/                     → Entrada con OAuth del servidor remoto (se activa con `OAUTH_SECRET`)
      index.ts                 → Rutas: metadatos, /authorize, /token, /register, /revoke
      sign-in.ts / pages.ts    → La página donde el cliente pega su clave, y el código de vuelta a la app
      tokens.ts                → Código → token, renovación, revocación, clave que hay detrás de un token
      sealer.ts                → Sella códigos y tokens (AES-256-GCM, una clave por tipo). No hay base de datos
      grant-ledger.ts          → En memoria: códigos ya usados, renovaciones repetidas y sesiones revocadas
      clients.ts               → Quién es la app: documento de metadatos (CIMD) o registro dinámico (DCR)
      public-host.ts / redirect-uri.ts / rate-limiter.ts / api-key.ts / form.ts / metadata.ts / config.ts
    client/
      catastrogps-api.ts       → Cliente HTTP hacia el backend Go
    tools/
      get-parcel.ts            → Tool: parcela por referencia o coordenadas
      search-address.ts        → Tool: dirección en texto libre → candidatos
      get-units.ts             → Tool: unidades/viviendas de una finca (ES/PV/NA), paginado
      resolve-reference.ts     → Tool: clasifica un texto (referencia/coordenadas/topónimo), gratis
      get-boundaries.ts        → Tool: geometría (GeoJSON / anillo), centroide, área
      get-solar.ts             → Tool: potencial solar (todos los países con referencia)
      get-agriculture.ts       → Tool: datos agrícolas (ES/PV/NA/PT/FR/IT/DE/AT/NL/CZ/PL)
      get-market.ts            → Tool: precio del suelo rústico de España, agregado (plan Developer)
      get-score.ts             → Tool: score 0-100 + factores cualitativos (todos los países con referencia)
      get-value-history.ts     → Tool: instantáneas de superficie/uso (ES/PV/NA/PT/FR/IT/DE/AT)
      compare-parcels.ts       → Tool: 2-3 parcelas (ES/PT/FR/IT/DE)
      get-parcel-subparcels.ts → Tool: subparcelas/cultivos (ES/forales/AT/EE/GR), de pago
      get-crop-catalog.ts      → Tool: catálogo de códigos de cultivo, gratis
      get-neighbors.ts         → Tool: parcelas colindantes
      list-provinces.ts / list-municipalities.ts / list-streets.ts → Tools: callejero del Catastro común
      get-land-value.ts / get-nearby-sales.ts → Tools del plan Developer: valor oficial del suelo, ventas (solo totales)
      get-buildings.ts / get-planning.ts / get-energy-certificates.ts / get-past-weather.ts / get-crop-history.ts / get-declared-crops.ts /
        get-electricity-grid.ts /
        get-eudr-plot.ts / get-parcel-companies.ts / get-building-permits.ts → Tools de Growth sobre una parcela
      get-risks-at-address.ts  → Tool del plan Startup: riesgos naturales de la parcela de una dirección
      start-batch.ts / get-batch.ts → Tools del plan Startup: lotes de hasta 100 parcelas
      search-parcels.ts / search-fields.ts / search-area.ts → Tools del plan Growth que buscan
      place.ts                 → Entradas comunes de lugar: parcela o punto con país, rectángulo, y sus errores
      period.ts                → Entradas comunes de un día o un periodo, y su error
      shared.ts                → Errores, anotaciones, cuota, créditos (`notice`, `attribution`, `sources`) y recorte de listas
    version.ts                 → Versión única (package.json, server.json, manifest.json, smithery.yaml la repiten; un test lo vigila)
    types/
      index.ts                 → Tipos TypeScript
  build/                       → Salida compilada
  tests/                       → Tests
  server.json                  → Registro oficial MCP (mcp-publisher)
  manifest.json                → Bundle MCPB (Claude Desktop, Smithery)
  smithery.yaml                → Lanzador stdio para Smithery/Glama
  PUBLISHING.md                → Checklist de publicación para Dani
  package.json
  tsconfig.json
```

## Stack

| Capa | Tecnología |
|------|-----------|
| Runtime | Node.js + TypeScript |
| SDK | `@modelcontextprotocol/sdk` |
| Transporte | stdio (npm) + Streamable HTTP remoto en `https://mcp.parcelgps.com/mcp` (Fly `parcelgps-mcp`, ams). Cada petición usa la clave del cliente; nunca una del servidor. Deploy: `flyctl deploy --remote-only` |
| Cliente HTTP | Fetch nativo |
| Auth | Hacia el backend: `X-API-Key`. Remoto: OAuth 2.1 (página propia donde se pega la clave) o la clave en `Authorization: Bearer` o `X-API-Key`. `?api_key=` se sigue aceptando para no romper a quien ya lo usa, pero no se recomienda en ningún mensaje ni documento |

## Tools disponibles (2.8.0)

Desde 2.0.0 todo va contra la API v1 en inglés (`/v1/...`); las rutas `/api/...` siguen vivas para la web/app pero están deprecadas para clientes de API.

| Tool | Endpoint backend | Países |
|------|------------------|--------|
| `get_parcel` | `GET /v1/parcels/:ref` · `GET /v1/search/coordinates` | Todos los de `wiredCountries`; UK solo coordenadas |
| `search_address` | `GET /v1/search/address/candidates?q=&country=&limit=` | ES (con PV/NA) y los países del enum de la OpenAPI; DK/SE/HR → `CNV_COVERAGE` |
| `get_units` | `GET /v1/parcels/:ref/units?country=&cursor=` | ES, PV, NA. Cobra una unidad por unidad servida |
| `resolve_reference` | `GET /v1/resolve?q=&hint=` | Todos; sin auth, no gasta cuota |
| `get_boundaries` | `GET /v1/parcels/:ref/polygon` | Todos menos UK |
| `get_solar_potential` | `GET /v1/parcels/:ref/solar` | Todos menos UK |
| `get_terrain` | `GET /v1/parcels/:ref/terrain?lat=&lng=` | Todos los de referencia, solo con la referencia (desde el 28-dic; `lat`/`lng` opcionales). Incluye `climate` (ERA5-Land) |
| `get_ground_motion` | `GET /v1/parcels/:ref/ground-motion?lat=&lng=` | Igual que terrain (el backend usa `terrainLocation` en los dos) |
| `get_agriculture` | `GET /v1/parcels/:ref/agriculture` | ES, PV, NA, PT, FR, IT, DE, AT, NL, CZ, PL |
| `get_market_data` | `GET /v1/parcels/:ref/market` | Desde Developer (free → `403 KEY_PLAN_001`, no cobra) y solo suelo rústico de ES/PV/NA, tenga lo que tenga construido (`price_note`: no valora construcciones): `crop_prices` + `zone_prices.rural`. Parcela urbana, rústico sin precio u otro país → `422 MKT_001`, no cobra. Nunca cifras urbanas. La descripción no nombra fuentes |
| `get_investment_score` | `GET /v1/parcels/:ref/score` | Todos menos UK. `availableComponents` decide qué factor es `not_available`; `risk` se da la vuelta (cantidad de riesgo: `low` es bueno); nunca los pesos |
| `get_value_history` | `GET /v1/parcels/:ref/value-history` (solo planes de pago) | ES, PV, NA, PT, FR, IT, DE, AT (donde `GetByRefcat` graba) |
| `compare_parcels` | `POST /v1/parcels/compare` `{parcels:[{reference,country}]}` | ES, PT, FR, IT, DE (PV/NA caen al Catastro común y fallan) |
| `get_parcel_subparcels` | `GET /v1/parcels/:ref/subparcels?country=&lang=` | ES (con forales), AT, DE, CZ, NL, FR, PT, SE, CH, FI, BE, IE, SI, EE, GR. De pago (0 si no hay); `503 SUB_001` no cobra |
| `get_parcel_sigpac` | `GET /v1/parcels/:ref/sigpac?country=&lang=` | ES, PV, NA. Recintos SIGPAC con geometría opcional. De pago (0 si no hay); `503 SIG_001` no cobra |
| `get_crop_catalog` | `GET /v1/reference/crops?lang=` | Todos; gratis, sin cuota |
| `get_neighbors` | `GET /v1/parcels/:ref/neighbors?country=` | ES (catastro); resto desde copia propia (`supported:false` gratis) |
| `list_provinces` / `list_municipalities` / `list_streets` | `GET /v1/locations/{provinces,municipalities?region=,streets?region=&municipality=&name=}` | España común |

Nuevas en 2.3.0. Con un plan menor responden `403 KEY_PLAN_001` sin cobrar: se pasa la frase de la API tal cual y no se
reintenta. Las cuatro que admiten punto van por `/v1/search/...` y piden `country`.

| Tool | Endpoint backend | Países | Plan | Unidades |
|------|------------------|--------|------|----------|
| `get_land_value` | `GET /v1/parcels/:ref/land-value` · `/v1/search/land-value` | DE (nueve Länder); media del suelo agrario en el resto menos CH, CY, IS, LI, UK | Developer | 1 |
| `get_nearby_sales` | `GET /v1/parcels/:ref/sales` · `/v1/search/sales` (con `limit=1`) | FR, LV, PL. Solo totales: ni una venta suelta, y sin precio los grupos de menos de 5 ventas | Developer | 1 |
| `get_buildings` | `GET /v1/parcels/:ref/buildings` | Todos menos UK. Máximo 20 edificios; `from_open_maps` dice qué valores salen de mapas abiertos | Startup | 1 |
| `get_planning` | `GET /v1/parcels/:ref/planning` · `/v1/search/planning` | ES, PV, NA, FR, BE, NL, LU, IE, DK, EE, LT, AT, CY; en parte DE, IT, CZ, FI, LV. Máximo 10 zonas | Startup | 1 |
| `get_energy_certificates` | `GET /v1/parcels/:ref/energy` | ES, PV, NA, FR, LV, IT (Piamonte). Máximo 10 certificados | Startup | 1 |
| `get_past_weather` | `GET /v1/parcels/:ref/weather` · `/v1/search/weather` | Todos; UK solo por punto. `measured` (estación oficial) y `estimated` (modelo) siempre separados | Startup | 1 |
| `get_crop_history` | `GET /v1/parcels/:ref/crop-history` | AT, BE (Valonia), FI, FR, PT, SE. `from_year`/`to_year` van como `from`/`to`; 5 cultivos por año como mucho | Growth | 1 |
| `get_declared_crops` | `GET /v1/parcels/:ref/declared-crops` | 17 países, los de `search_fields`; último año publicado; 15 cultivos como mucho | Growth | 1 |
| `get_building_permits` | `GET /v1/parcels/:ref/building-permits` · `/v1/search/building-permits` | FR. Solo empresas y organismos, nunca particulares; 20 permisos como mucho por llamada | Growth | 1 |
| `get_electricity_grid` | `GET /v1/parcels/:ref/grid` | Todos menos UK; capacidad libre en ES y DK | Growth | 1 |
| `get_eudr_plot` | `GET /v1/parcels/:ref/eudr` | Todos menos UK; `country` obligatorio porque se escribe en el fichero. El fichero va si tiene 100 puntos o menos, o con `full_geolocation` | Growth | 5 |
| `search_parcels` | `GET /v1/search/parcels/count` y después `/v1/search/parcels` | ES sin PV ni NA | Growth | 1 + 5 por parcela |
| `search_fields` | `GET /v1/search/fields` | Los de `FIELD_COUNTRIES` | Growth | 1 por recinto |
| `search_area` | `GET /v1/search/area` (con `geometry=none`) | Los de `AREA_COUNTRIES` | Growth | 1 por parcela |
| `get_parcel_companies` | `GET /v1/parcels/:ref/companies?country=FR` | FR | Growth | 1 |

| `get_risks_at_address` | `GET /v1/search/risks?address=&country=` | Los 23 de `EXACT_ADDRESS_COUNTRIES` (PV y NA con ES). Solo el número exacto: si no existe, `404` gratis con `details.similarAddresses`. Son los riesgos de hoy: nunca prometer escenarios futuros ni que sirve para la taxonomía de la UE | Startup | 1 |
| `start_batch` | `POST /v1/batch` | `BATCH_COUNTRIES`. Referencias o direcciones, 100 filas como mucho (la API acepta 1.000). Es la única que no es de solo lectura: llamarla dos veces cobra dos lotes | Startup (cinco capas, Growth) | Cada fila paga sus capas y la búsqueda de su dirección (contrato, `POST /batch`) |
| `get_batch` | `GET /v1/batch/:id` (`format=csv` y `geojson` se devuelven como texto) | Los de `start_batch`. 10 filas por página, 50 como mucho; un CSV largo se corta por fila y un GeoJSON largo no se da a medias | Startup | 0 |

Sin tool a propósito: mapas (`/v1/tiles`), que son para programas y no para una conversación.

Anotaciones: cada tool lleva `...readOnlyTool("Título")`, o `...sendingTool("Título")` si envía algo. Un test recorre
todas las registradas y falla si a una le faltan.

Cuota: el cliente lee de cada respuesta `X-Quota-*` (mensual), `X-Quota-Overage`/`-Balance`/`-Overage-Unit-Price`/
`-Overage-Remaining` (saldo prepagado), `X-RateLimit-*` (ráfaga por minuto) y `X-Quota-Finca-Cap*` (tope por finca en
`/units`), y cada tool devuelve un objeto `quota` de ESA respuesta (no del `lastQuota` compartido). Sin saldo la API
responde `429 KEY_AUTH_004`; no existe 402.

Qué plan abre cada función lo decide la API (`x-plan-matrix` del contrato). El MCP no lleva la tabla en el código: solo
dice el plan en la descripción de cada tool, con `fromPlan()`.

Coordenadas: siempre `GET /v1/search/coordinates`. El `POST` antiguo solo despacha 8 países y
manda el resto a España.

## Países soportados

Espejo de `wiredCountries` en `backend/internal/conversion/infrastructure/http/resolve_controller.go`
(`tests/types.test.ts` lo compara). Si cambia allí, cambia en `src/types/index.ts` y en la tabla
del README. Cada función nueva tiene su lista (`PLANNING_COUNTRIES`, `FIELD_COUNTRIES`…), copiada del enum `country` del
contrato.

Cifra pública: «official cadastre of 25 European countries, partial in Sweden and Scotland». Búsqueda por dirección: 24
países. Ninguna otra.

## OAuth del servidor remoto

- Los tokens llevan la clave del cliente cifrada con `OAUTH_SECRET`. Cambiar el secreto cierra todas las sesiones.
- Los prefijos `pgat_`, `pgrt_`, `pgco_`, `pgcl_` y `pgsi_` son nuestros. Lo demás que llegue en `Authorization: Bearer` se
  trata como clave de la API, igual que siempre.
- La clave se comprueba con `GET /v1/locations/municipalities` sin región: la API mira la clave antes que el parámetro y
  responde `400 VALIDATION_ERROR` si la clave vale, sin cobrar. Si la API cambia ese orden, hay que cambiar `api-key.ts`.
- Con `http://localhost` se ignora el puerto al comparar la dirección de vuelta (lo pide Claude Code). El resto, exacto.
- La página no lleva `form-action` en su CSP ni `Cross-Origin-Opener-Policy`: romperían la vuelta a Claude.
- No se usa `mcpAuthRouter` del SDK: necesita Express y no anuncia CIMD ni `iss`. Del SDK salen las clases de error.
- Nunca una clave, un código o un token en un log. El log lleva la ruta sin parámetros.

## Pricing MCP

| Plan | Precio | Llamadas/mes |
|------|--------|-------------|
| Free | 0€ | 25 |
| Developer | 19€ | 5.000 |
| Startup | 49€ | 15.000 |
| Growth | 99€ | 50.000 |
| Enterprise | A medida | A medida |

## Reglas

- Todo el código en TypeScript strict (`strict: true` en tsconfig)
- Cada tool en su propio archivo en `tools/`
- El cliente HTTP centralizado en `client/catastrogps-api.ts` — nunca llamar al backend directamente desde tools
- Validar inputs de cada tool antes de llamar al backend
- Score devuelto como factores cualitativos, nunca como fórmula numérica
- Datos de mercado siempre agregados, nunca precios individuales
- Respuestas cortas: las listas se recortan con `firstOf()` y se dice cuántas entradas faltan (`..._left_out`)
- `notice`, `attribution` y `sources` van siempre con los datos (`credits()`)
- Las entradas de una tool nueva van en `z.object({...}).strict()`: un argumento que no existe se rechaza, porque
  ignorarlo gasta unidades en algo que nadie pidió. Cada esquema se crea de nuevo (`latitudeInput()`, `boxInput()`): una
  instancia de zod reutilizada sale como `$ref` y algunos clientes no la entienden
- Rate limiting por API key — respetar límites del plan
- Logs estructurados con contexto (tool, refcat, país)
- Tests para cada tool con mocks del cliente HTTP
