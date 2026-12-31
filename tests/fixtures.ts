const SOURCE = { name: "Official source", licence: "CC BY 4.0", url: "https://official.example" };

export const CREDITS = {
  notice: "What the data is and what it is not.",
  attribution: "© Official source",
  sources: [SOURCE],
};

export const BUILDINGS = {
  reference: "ZDK00-A-2605",
  country: "NL",
  latitude: 52.476123,
  longitude: 4.809194,
  parcelArea: 179,
  summary: {
    buildings: 2, footprint: 70, coveredShare: 38.9, dwellings: 1, height: 6.5, oldestYear: 1906, newestYear: 1989,
  },
  buildings: [
    {
      id: "0479100000022660",
      inRegister: true,
      use: "residential",
      officialUse: { name: "woonfunctie" },
      height: 6.5,
      yearBuilt: 1906,
      dwellings: 1,
      footprint: 56.9,
      areaInside: 56.9,
      shareInside: 100,
      estimates: { floorsAboveGround: 2, floorsFrom: "height" },
      sources: { dwellings: "NL-BAG", height: "NL-3DBAG", use: "NL-BAG", yearBuilt: "NL-BAG" },
    },
    {
      id: "way/2",
      inRegister: false,
      use: "garage",
      height: 2.4,
      footprint: 12.8,
      shareInside: 100,
      sources: { height: "OVERTURE", use: "OVERTURE" },
    },
  ],
  notice: CREDITS.notice,
  sources: [
    { ...SOURCE, id: "NL-BAG", name: "Kadaster, BAG", basis: "official" },
    { ...SOURCE, id: "NL-3DBAG", name: "3DBAG", basis: "measured" },
    { ...SOURCE, id: "OVERTURE", name: "Overture Maps", basis: "community", dataDate: "2026-11" },
  ],
  attribution: "© Kadaster, BAG · © 3DBAG · © Overture Maps",
};

export const PLANNING = {
  reference: "75101000AJ0002",
  country: "FR",
  latitude: 48.86038,
  longitude: 2.33854,
  area: 27227,
  landClasses: [{ landClass: "urban", share: 100 }],
  zones: [
    {
      id: "z4497363",
      level: "general_plan",
      code: "UG",
      name: "Zone urbaine générale",
      landClass: "urban",
      officialClass: { code: "U", name: "Zone urbaine" },
      share: 65,
      area: 17622,
      limits: { maxFloors: 4, maxHeight: 12.5, maxSiteCoverage: 0.6 },
      plan: { id: "75056_PLU_20260616", name: "PLU PARIS", type: "PLU", approvedOn: "2026-06-16" },
      documentUrl: "https://documents.example/75056_reglement.pdf",
    },
    { id: "z4497382", level: "general_plan", code: "UV", landClass: "urban", share: 35, area: 9605 },
  ],
  ...CREDITS,
};

export const ENERGY = {
  reference: "6995803PB5169N0056OH",
  country: "ES",
  summary: {
    certificates: 1,
    units: 1,
    latestIssuedOn: "2019-06-03",
    energyRating: { mostFrequent: "E", best: "E", worst: "E" },
    emissionsRating: { mostFrequent: "E", best: "E", worst: "E" },
  },
  certificates: [{
    issuedOn: "2019-06-03",
    energyRating: "E",
    emissionsRating: "E",
    primaryEnergy: 100.78,
    emissions: 20.55,
    stage: "existing",
    use: "flat",
    area: 80,
    builtYear: 1994,
    unit: { reference: "6995803PB5169N0056OH", stair: "7", floor: "01", door: "B" },
    linkedBy: "reference",
  }],
  ...CREDITS,
  sources: [{ ...SOURCE, updatedOn: "2026-12-16", latestCertificate: "2026-10-30" }],
};

export const BUILDING_PERMITS = {
  reference: "34172000SE0104",
  country: "FR",
  latitude: 43.5974,
  longitude: 3.9086,
  radius: 250,
  onParcel: {
    matches: 1,
    permits: [{
      id: "PC03417224X0001", type: "building_permit", status: "started", work: "new_build", use: "housing",
      filedOn: "2024", authorisedOn: "2025-06-18", startedOn: "2026-01-19", dwellings: 253, newArea: 8018, storeys: 12,
      landArea: 1751, company: { name: "EXAMPLE PROMOTION", siren: "123456782", activity: "41.10A" },
      references: ["34172000SE0104"], address: "20 RUE MAIA PLISSETSKAIA", municipality: "Montpellier",
      position: "parcel", latitude: 43.5974, longitude: 3.9086,
    }],
  },
  matches: 18,
  nearby: [{
    id: "PD03417225X0002", type: "demolition_permit", status: "authorised", authorisedOn: "2025-07-01",
    demolishedArea: 300, references: ["A1", "A2", "A3", "A4", "A5", "A6", "A7"], position: "approximate", distance: 24,
  }],
  nextCursor: "k",
  summary: {
    dwellings: 895,
    newArea: 60676,
    types: [{ name: "building_permit", permits: 13, dwellings: 895, newArea: 60676 }],
    statuses: [{ name: "started", permits: 5, dwellings: 391, newArea: 18363 }],
    uses: [],
    years: [],
  },
  coverage: { from: "2013-01-01", to: "2026-10-31", published: "2026-11-27" },
  ...CREDITS,
};

export const CROP_HISTORY = {
  reference: "25101C0194/00C000",
  country: "BE",
  territory: "Wallonia",
  surface: 22619,
  from: 2024,
  to: 2025,
  summary: {
    campaigns: 2,
    declaredCampaigns: 1,
    differentMainCrops: 1,
    mainCrops: [{ group: "sugarBeet", name: "Sugar beet", campaigns: 1, lastYear: 2025 }],
    latestMainCrop: { group: "sugarBeet", name: "Sugar beet", since: 2025 },
  },
  campaigns: [
    {
      year: 2025,
      status: "declared",
      declaredShare: 98.7,
      mainCrop: { group: "sugarBeet", name: "Sugar beet" },
      crops: [{
        group: "sugarBeet", name: "Sugar beet", code: "91", officialName: "Betterave sucrière", areaHa: 2.233, share: 98.7,
      }],
    },
    { year: 2024, status: "notDeclared" },
  ],
  ...CREDITS,
};

export const PARCEL_CROPS = {
  reference: "41024A10800018",
  country: "ES",
  surface: 264010,
  status: "declared",
  declaredShare: 100,
  mainCrop: { group: "sunflower", name: "Sunflower" },
  crops: [{
    group: "sunflower", name: "Sunflower", code: "33", officialName: "GIRASOL", year: 2025, areaHa: 26.3981, share: 100,
    irrigated: false, sigpac: ["41:24:0:0:108:18:1"],
  }],
  ...CREDITS,
};

export const WEATHER_DAY = {
  reference: "12050102300744",
  country: "DE",
  latitude: 52.39451,
  longitude: 13.03909,
  from: "2025-07-03",
  to: "2025-07-03",
  measurements: "available",
  summary: {
    measured: {
      rainMm: { value: 0.5, days: 1 },
      maxGustKmh: { value: 49.3, date: "2025-07-03", stationId: "DE-03987", days: 1 },
      maxTemperatureC: { value: 26.1, date: "2025-07-03", stationId: "DE-03987", days: 1 },
      snowDepthCm: { value: 0, date: "2025-07-03", stationId: "DE-03987", days: 1 },
    },
    estimated: {
      rainMm: { value: 0.4, days: 1 },
      maxWindKmh: { value: 30, date: "2025-07-03", days: 1 },
    },
  },
  days: [{
    date: "2025-07-03",
    measured: {
      rainMm: { value: 0.5, stationId: "DE-03987" },
      maxGustKmh: { value: 49.3, stationId: "DE-03987" },
      maxTemperatureC: { value: 26.1, stationId: "DE-03987" },
      snowDepthCm: { value: 0, stationId: "DE-03987" },
    },
    estimated: { rainMm: 0.4, maxWindKmh: 30, maxTemperatureC: 26.3, minTemperatureC: 15.4 },
  }],
  stations: [{
    id: "DE-03987",
    name: "Potsdam",
    latitude: 52.3812,
    longitude: 13.0622,
    altitude: 81,
    distance: 2157,
    rainDay: "from 06:00 UTC of the day to 06:00 UTC of the next day",
  }],
  ...CREDITS,
};

const MAGALLON = {
  id: "es-r1-299-magallon",
  country: "ES",
  name: "MAGALLON",
  operator: "EDISTRIBUCIÓN",
  kind: "distribution",
  region: "Zaragoza",
  municipality: "Magallón",
  latitude: 41.846378,
  longitude: -1.378845,
  voltages: [220, 66],
  distance: 338,
  capacity: [
    { direction: "generation", voltage: 66, free: 0, occupied: 100.44, pending: 0, unit: "MW", reserved: false,
      faultLimited: true, dataDate: "2026-11" },
    { direction: "demand", voltage: 66, free: 4.3, occupied: 60.7, pending: 0, unit: "MW", reserved: false,
      faultLimited: false, dataDate: "2026-11" },
  ],
};

export const GRID = {
  reference: "50154A50100100",
  country: "ES",
  latitude: 41.8427524,
  longitude: -1.3804716,
  radius: 15000,
  nearest: [
    { id: "osm-1", country: "ES", name: "SET Valcardera", latitude: 41.84357, longitude: -1.376435, voltages: [220, 30],
      distance: 213, capacity: [] },
    MAGALLON,
  ],
  nearestWithFreeCapacity: { generation: null, demand: MAGALLON },
  lines: [
    { kind: "line", operator: "Red Eléctrica de España", voltages: [220], distance: 0, crossesParcel: true,
      lengthInside: 188 },
    { kind: "cable", voltages: [66], distance: 27, crossesParcel: false },
  ],
  capacityPublished: true,
  ...CREDITS,
};

export const EUDR_PLOT = {
  reference: "33529000CO0004",
  country: "FR",
  areaHa: 22.4695,
  officialAreaHa: 22.464,
  areaCheck: "matches",
  shape: { polygons: 1, points: 32, holesSplit: 0, crossingsFixed: false },
  forest: {
    signal: "tree_loss_detected",
    treeCover2020: { areaHa: 22.4695, percent: 100 },
    treeLossSince2021: { areaHa: 22.4695, byYear: [{ year: 2022, areaHa: 6.6698 }, { year: 2023, areaHa: 11.1528 }] },
    lastYear: 2025,
  },
  geolocation: {
    type: "FeatureCollection",
    features: [{
      type: "Feature",
      properties: { ProducerCountry: "FR", ProductionPlace: "33529000CO0004" },
      geometry: {
        type: "Polygon",
        coordinates: [[[-1.169021, 44.547231], [-1.169806, 44.550412], [-1.169021, 44.547231]]],
      },
    }],
  },
  ...CREDITS,
};

export const LAND_VALUE = {
  reference: "12050102300744",
  country: "DE",
  latitude: 52.39451,
  longitude: 13.03909,
  area: 465,
  currency: "EUR",
  officialValues: [
    {
      id: "DE-BB-00401005",
      pricePerM2: 850,
      date: "2026-01-01",
      share: 92,
      area: 426,
      development: "building_land",
      uses: ["residential"],
      officialUse: "W",
      developmentCharges: "none_due",
      standardPlot: { floorAreaRatio: "1.4" },
      zone: "00401005",
      zoneName: "Potsdam, Breite Straße",
      municipality: "Potsdam",
    },
  ],
  ...CREDITS,
};

export const FARMLAND_VALUE = {
  country: "NL",
  latitude: 52.476123,
  longitude: 4.809194,
  currency: "EUR",
  officialValues: [],
  farmland: {
    regionCode: "NL32",
    regionName: "Noord-Holland",
    prices: [{ landType: "arable_land", pricePerHa: 100000, pricePerM2: 10, year: 2024, level: "region" }],
    rents: [{ landType: "arable_land", rentPerHaPerYear: 900, year: 2024, level: "large_region" }],
  },
  ...CREDITS,
};

const INVENTED_SALE = {
  id: "fr-invented",
  soldOn: "2024-02-01",
  nature: "sale",
  propertyType: "house",
  price: 312345,
  pricePerM2: 3003,
  areaBasis: "built",
  builtArea: 104,
  parcels: 1,
  references: ["33529000CO0001"],
  address: "12 RUE DE L EXEMPLE",
  municipality: "La Teste-de-Buch",
  position: "exact",
  latitude: 44.5561,
  longitude: -1.1534,
  distance: 412,
};

export const INVENTED_SALES = {
  reference: "33529000CO0004",
  country: "FR",
  latitude: 44.5487,
  longitude: -1.1666,
  radius: 1000,
  currency: "EUR",
  soldHere: {
    matches: 2,
    sales: [
      { ...INVENTED_SALE, id: "fr-here-1", soldOn: "2022-05-09", price: 277111 },
      { ...INVENTED_SALE, id: "fr-here-2", soldOn: "2025-06-12", price: 288222 },
    ],
  },
  matches: 12,
  nearby: [INVENTED_SALE],
  nextCursor: "1",
  statistics: [
    {
      propertyType: "house",
      areaBasis: "built",
      sales: 10,
      medianPrice: 305000,
      medianPricePerM2: 2950,
      lowerQuartilePricePerM2: 2600,
      upperQuartilePricePerM2: 3300,
      years: [
        { year: "2024", sales: 4, medianPrice: 298444, medianPricePerM2: 2911, lowerQuartilePricePerM2: 2511,
          upperQuartilePricePerM2: 3211 },
        { year: "2025", sales: 6, medianPrice: 310000, medianPricePerM2: 3000, lowerQuartilePricePerM2: 2700,
          upperQuartilePricePerM2: 3350 },
      ],
    },
    {
      propertyType: "land",
      landUse: "forest",
      areaBasis: "land",
      sales: 1,
      medianPrice: 9111,
      medianPricePerM2: 0.61,
      lowerQuartilePricePerM2: 0.61,
      upperQuartilePricePerM2: 0.61,
      years: [
        { year: "2024", sales: 1, medianPrice: 9111, medianPricePerM2: 0.61, lowerQuartilePricePerM2: 0.61,
          upperQuartilePricePerM2: 0.61 },
      ],
    },
  ],
  coverage: { from: "2021-07-01", to: "2026-06-30", published: "2026-10-20" },
  ...CREDITS,
};

export const PARCEL_COMPANIES = {
  reference: "33529000CO0025",
  country: "FR",
  companies: [{
    id: "213305295",
    siren: "213305295",
    name: "COMMUNE DE LA TESTE DE BUCH",
    legalForm: "COM",
    type: "municipality",
    rights: ["owner"],
  }],
  dataDate: "2026-01-01",
  ...CREDITS,
};

export const FOUND_PARCELS = {
  country: "ES",
  count: 1,
  items: [{
    reference: "3629401XM7133B",
    country: "ES",
    address: "CL ROGER DE FLOR 19",
    postalCode: "50017",
    municipality: "ZARAGOZA",
    municipalityCode: "50297",
    region: "Zaragoza",
    latitude: 41.6481627,
    longitude: -0.9161733,
    landType: "urban",
    mainUse: "residential",
    yearBuilt: 1965,
    floors: 13,
    dwellings: 604,
    units: 650,
    parcelArea: 4897,
    builtArea: 53215,
    areaByUse: { residential: 38957, retail: 3240 },
  }],
  nextCursor: "PAGE_2",
  unitsSpent: 5,
  dataDate: "2026-08-14",
  attribution: "Source: Dirección General del Catastro, 2026-08-14",
};

export const PARCEL_COUNT = {
  country: "ES",
  municipalities: 1,
  parcels: 2427,
  dwellings: 109989,
  builtArea: 13174157,
  parcelArea: 2426148,
  unitsForAll: 12135,
  dataDate: "2026-08-14",
  attribution: "Source: Dirección General del Catastro, 2026-08-14",
};

export const FIELDS = {
  country: "ES",
  latitude: 42.46,
  longitude: -2.45,
  radius: 20000,
  matches: 1167,
  totalAreaHa: 4227.03,
  crops: [{ group: "vineyard", name: "Vineyard", fields: 1167, areaHa: 4227.03 }],
  fields: [{
    id: "es25-617fq-2r",
    crop: { group: "vineyard", name: "Vineyard", code: "102", officialName: "VIÑA" },
    year: 2025,
    areaHa: 5,
    latitude: 42.477448,
    longitude: -2.435105,
    distance: 2293,
    irrigated: false,
    sigpac: "26:900:0:0:6:66:10",
  }],
  count: 1,
  unitsSpent: 1,
  nextCursor: "1",
  ...CREDITS,
  sources: [{ ...SOURCE, territory: "Spain", year: 2025 }],
};

export const PARCELS_IN_AREA = {
  country: "ES",
  area: { shape: "circle", surface: 11292 },
  total: 24,
  count: 1,
  items: [{
    reference: "2432103UK2523S",
    country: "ES",
    label: "03",
    latitude: 40.2088249,
    longitude: -5.0873583,
    measuredArea: 85.8,
    areaInside: 85.8,
    shareInside: 100,
  }],
  nextCursor: "PAGE_2",
  unitsSpent: 1,
  ...CREDITS,
  sources: [{ ...SOURCE, dataDate: "2026-12" }],
};

export const RISKS_AT_ADDRESS = {
  reference: "9872023VH5797S",
  country: "ES",
  address: "CALLE GLORIA 51",
  layer: "risks",
  items: [
    { key: "flood", level: "none", summary: "The parcel is outside the mapped flood zones." },
    { key: "heat", level: "high", summary: "Very hot days are frequent here." },
  ],
  attribution: "Source: Catastro GPS",
};

export const CLOSEST_ADDRESSES = [{
  reference: "9872024VH5797S",
  country: "ES",
  address: "CALLE GLORIA 49",
  number: 49,
  municipality: "SANTA CRUZ DE MUDELA",
  region: "CIUDAD REAL",
  latitude: 38.64,
  longitude: -3.46,
  confidence: 0.6,
  numberMatches: false,
  municipalityMatches: true,
}];

const BATCH_ID = "0b9d6c1e-2f4a-4f8e-9e63-5a1c2d3e4f50";

export const PENDING_BATCH = {
  id: BATCH_ID,
  status: "pending",
  layers: ["parcel", "risks"],
  referenceCount: 3,
  processed: 0,
  succeeded: 0,
  failed: 0,
  unitsCharged: 8,
  unitsReturned: 0,
  createdAt: "2026-12-29T10:00:00Z",
  results: [],
};

export const FINISHED_BATCH = {
  ...PENDING_BATCH,
  status: "partial_failure",
  processed: 3,
  succeeded: 2,
  failed: 1,
  unitsCharged: 4,
  unitsReturned: 4,
  completedAt: "2026-12-29T10:00:09Z",
  summary: { risks: { flood: { high: 1, none: 1 } } },
  results: [
    {
      index: 0,
      reference: "46250A01200034",
      status: "ok",
      country: "ES",
      units: 1,
      layers: { parcel: { reference: "46250A01200034", municipality: "ALZIRA" } },
      layerErrors: { risks: "There is no data for this layer here. Not charged." },
    },
    {
      index: 1,
      reference: "9872023VH5797S",
      address: "Calle Gloria 51, Santa Cruz de Mudela",
      matchedAddress: "CALLE GLORIA 51",
      status: "ok",
      country: "ES",
      units: 3,
      layers: { risks: RISKS_AT_ADDRESS },
    },
    {
      index: 2,
      reference: "",
      address: "Calle Gloria 510, Santa Cruz de Mudela",
      status: "not_found",
      country: "ES",
      units: 0,
      error: "No parcel was found at this exact address; similarAddresses has the closest ones. Not charged.",
      similarAddresses: [{ reference: "9872024VH5797S", address: "CALLE GLORIA 49" }],
    },
  ],
  nextCursor: "3",
};

export const BATCH_TABLE =
  "index,reference,status,country,municipality,risks.flood,units,error\n" +
  "0,46250A01200034,ok,ES,ALZIRA,high,2,\n" +
  "1,9999999XX9999X,not_found,,,,0,No parcel was found for this reference. Not charged.\n";
