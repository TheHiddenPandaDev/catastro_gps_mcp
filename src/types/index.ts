export const SUPPORTED_COUNTRIES = [
  "ES", "PV", "NA", "PT", "FR", "IT", "DE", "AT", "CH", "LI",
  "BE", "NL", "LU", "PL", "CZ", "SK", "SI", "HR", "BG", "GR",
  "CY", "DK", "SE", "NO", "FI", "IS", "EE", "LV", "LT", "IE",
  "UK",
] as const;
export type CountryCode = (typeof SUPPORTED_COUNTRIES)[number];

export const COORDINATES_ONLY_COUNTRIES = ["UK"] as const;

export const REFERENCE_COUNTRIES = [
  "ES", "PV", "NA", "PT", "FR", "IT", "DE", "AT", "CH", "LI",
  "BE", "NL", "LU", "PL", "CZ", "SK", "SI", "HR", "BG", "GR",
  "CY", "DK", "SE", "NO", "FI", "IS", "EE", "LV", "LT", "IE",
] as const;
export type ReferenceCountryCode = (typeof REFERENCE_COUNTRIES)[number];

export const COORDINATES_ONLY_MESSAGES: Record<(typeof COORDINATES_ONLY_COUNTRIES)[number], string> = {
  UK: "United Kingdom parcels can only be looked up by coordinates, and only in Scotland.",
};

export const MARKET_COUNTRIES = ["ES", "PV", "NA", "PT", "FR", "IT", "DE"] as const;

export const AGRICULTURE_COUNTRIES = ["ES", "PV", "NA", "PT", "FR", "IT", "DE", "AT", "NL", "CZ", "PL"] as const;

export const SALES_COUNTRIES = ["FR", "LV", "PL"] as const;

export const LAND_VALUE_COUNTRIES = [
  "AT", "BE", "BG", "CZ", "DE", "DK", "EE", "ES", "FI", "FR", "GR", "HR", "IE", "IT",
  "LT", "LU", "LV", "NA", "NL", "NO", "PL", "PT", "PV", "SE", "SI", "SK",
] as const;

export const PLANNING_COUNTRIES = [
  "AT", "BE", "CY", "CZ", "DE", "DK", "EE", "ES", "FI", "FR", "IE", "IT", "LT", "LU", "LV", "NA", "NL", "PV",
] as const;

export const ENERGY_COUNTRIES = ["ES", "PV", "NA", "FR", "IT", "LV"] as const;

export const AREA_COUNTRIES = ["AT", "DE", "ES", "FR", "HR", "IE", "IT", "LU", "LV", "NA", "PT", "PV"] as const;

export const CROP_HISTORY_COUNTRIES = ["AT", "BE", "FI", "FR", "PT", "SE"] as const;

export const PERMIT_COUNTRIES = ["FR"] as const;

export const PERMIT_TYPES = ["building_permit", "prior_declaration", "development_permit", "demolition_permit"] as const;

export const PERMIT_STATUSES = ["authorised", "started", "completed", "cancelled"] as const;

export const FIELD_COUNTRIES = [
  "AT", "BE", "BG", "CZ", "DE", "DK", "ES", "FI", "FR", "IE", "LV", "NA", "NL", "PL", "PT", "PV", "SE", "SI", "SK",
] as const;

export const VALUE_HISTORY_COUNTRIES = ["ES", "PV", "NA", "PT", "FR", "IT", "DE", "AT"] as const;
export type ValueHistoryCountryCode = (typeof VALUE_HISTORY_COUNTRIES)[number];

export const SITE_ANALYSIS_COUNTRIES = [
  "ES", "PV", "NA", "PT", "FR", "IT", "DE", "AT", "CH", "LI",
  "BE", "NL", "LU", "PL", "CZ", "SK", "SI", "BG", "GR",
  "CY", "DK", "SE", "NO", "FI", "IS", "EE", "LV", "LT", "IE", "HR",
] as const;
export type SiteAnalysisCountryCode = (typeof SITE_ANALYSIS_COUNTRIES)[number];

export const ADDRESS_COUNTRIES = [
  "ES", "FR", "IT", "DE", "AT", "NL", "BE", "PL", "CZ", "DK", "NO", "FI", "EE",
  "LV", "LT", "SI", "SK", "BG", "GR", "CY", "LU", "IS", "IE", "UK", "PT",
] as const;
export type AddressCountryCode = (typeof ADDRESS_COUNTRIES)[number];

export const EXACT_ADDRESS_COUNTRIES = [
  "ES", "FR", "IT", "DE", "AT", "NL", "BE", "PL", "CZ", "DK", "NO", "FI", "EE",
  "LV", "LT", "SI", "SK", "BG", "GR", "CY", "LU", "IS", "IE", "PT",
] as const;

export const BATCH_COUNTRIES = [
  "ES", "PV", "NA", "PT", "FR", "IT", "DE", "AT", "BE", "NL", "LU", "PL", "CZ", "SK",
  "SI", "HR", "BG", "GR", "CY", "DK", "SE", "NO", "FI", "IS", "EE", "LV", "LT", "IE",
] as const;

export const BATCH_LAYERS = [
  "parcel", "risks", "water", "soil", "protections", "services", "planning", "land-value", "sales", "buildings",
  "energy", "weather", "notices", "changes", "grid", "crop-history", "declared-crops",
  "building-permits", "eudr", "companies",
] as const;

export const UNITS_COUNTRIES = ["ES", "PV", "NA"] as const;
export type UnitsCountryCode = (typeof UNITS_COUNTRIES)[number];

export const COMPARE_COUNTRIES = ["ES", "PT", "FR", "IT", "DE"] as const;
export type CompareCountryCode = (typeof COMPARE_COUNTRIES)[number];

export const CROP_LANGUAGES = ["es", "ca", "en", "pt", "fr", "it", "de", "pl", "nl", "cs"] as const;
export type CropLanguage = (typeof CROP_LANGUAGES)[number];

export const COUNTRY_CODES_TEXT =
  "ES Spain, PV Basque Country, NA Navarre, PT Portugal, FR France, IT Italy, DE Germany, " +
  "AT Austria, BE Belgium, NL Netherlands, LU Luxembourg, " +
  "PL Poland, CZ Czechia, SK Slovakia, SI Slovenia, HR Croatia, BG Bulgaria, GR Greece, " +
  "CY Cyprus, DK Denmark, SE Sweden, NO Norway, FI Finland, IS Iceland, EE Estonia, " +
  "LV Latvia, LT Lithuania, IE Ireland, UK United Kingdom. CH Switzerland and LI Liechtenstein only for the " +
  "weather and the electricity grid of a point: the licence of their cadastre does not cover this service";

export interface ApiResponse<T> {
  success: boolean;
  data: T;
  remainingSearches?: number;
  quota?: Quota;
}

export interface Quota {
  plan?: string;
  limit?: number;
  remaining?: number;
  resetsAt?: string;
  overage?: {
    enabled: boolean;
    balanceEur?: number;
    unitPriceEur?: number;
    unitsLeft?: number;
  };
  perMinute?: {
    limit?: number;
    remaining?: number;
    resetSeconds?: number;
  };
  fincaCap?: {
    cap: number;
    used?: number;
  };
  freeTries?: {
    limit: number;
    used?: number;
  };
}

export interface AvailableFields {
  use?: boolean;
  landClass?: boolean;
  yearBuilt?: boolean;
  builtArea?: boolean;
  ownershipShare?: boolean;
  dwellings?: boolean;
  floors?: boolean;
  address?: boolean;
  addressSearch?: boolean;
}

export interface ParcelData {
  reference: string;
  parcelReference?: string;
  country?: string;
  address?: string;
  postalCode?: string;
  municipality?: string;
  region?: string;
  latitude: number;
  longitude: number;
  googleMapsUrl?: string;
  propertyType?: string;
  use?: string;
  landClass?: string;
  builtArea?: number;
  parcelArea?: number;
  yearBuilt?: number;
  ownershipShare?: number;
  staircase?: string;
  floor?: string;
  door?: string;
  dwellings?: number;
  floors?: number;
  source?: string;
  fromOwnCopy?: boolean;
  polygon?: number[][];
  subparcelCount?: number;
  cropSummary?: CropShare[];
  availableFields?: AvailableFields;
}

export type CoordinatesSearchData = ParcelData;

export interface CropShare {
  cropCode?: string;
  crop?: string;
  cropOriginal?: string;
  useClass?: string;
  area: number;
  share: number;
}

export interface Subparcel {
  id: string;
  cropCode?: string;
  crop?: string;
  cropOriginal?: string;
  intensity?: number;
  area: number;
  landType?: string;
  landClass?: string;
  kind: "cadastral" | "declaredCrop" | "landCover";
  useClass?: string;
  useClassName?: string;
  source?: string;
  geometry?: unknown;
}

export interface SubparcelsData {
  reference: string;
  country?: string;
  parcelArea?: number;
  count: number;
  subparcels: Subparcel[];
}

export const SIGPAC_COUNTRIES = ["ES", "PV", "NA"] as const;

export interface SIGPACParcelKey {
  province: number;
  municipality: number;
  aggregate: number;
  zone: number;
  polygon: number;
  parcel: number;
}

export interface SIGPACEnclosure extends SIGPACParcelKey {
  id: string;
  enclosure: number;
  landUseCode: string;
  landUse?: string;
  cropCode?: string;
  useClass?: string;
  useClassName?: string;
  areaHa: number;
  irrigationPct: number | null;
  meanSlopePct: number | null;
  altitudeM: number | null;
  pastureEligibilityPct: number | null;
  capRegion: number | null;
  incidents: Array<{ code: number; description?: string }> | null;
  geometry: unknown;
}

export interface SIGPACData {
  reference: string;
  country: string;
  sigpacParcel: SIGPACParcelKey | null;
  match?: "reference" | "point";
  count: number;
  totalAreaHa: number;
  crs: string;
  retrievedAt?: string;
  source?: { name?: string; provider?: string; license?: string; attribution?: string; url?: string };
  enclosures: SIGPACEnclosure[] | null;
}

export interface CropReference {
  code: string;
  source: string;
  name: string;
  original: string;
  useClass?: string;
  labels: Record<string, string>;
}

export interface UseClassReference {
  code: string;
  name: string;
  labels: Record<string, string>;
}

export interface CropCatalogData {
  locale: string;
  locales: string[];
  sources: string[];
  count: number;
  useClasses: UseClassReference[];
  crops: CropReference[];
}

export interface NeighborsData {
  country: string;
  supported: boolean;
  count: number;
  neighbors: Array<{ reference: string; latitude: number; longitude: number }>;
}

export interface ProvincesData {
  total: number;
  provinces: Array<{ code: string; name: string }>;
}

export interface MunicipalitiesData {
  total: number;
  municipalities: Array<{ code: string; ineCode?: string; name: string }>;
}

export interface StreetsData {
  total: number;
  streets: Array<{ code: string; type: string; name: string; fullName: string }>;
}

export interface AddressCandidate {
  reference: string;
  country?: string;
  address?: string;
  number?: number;
  postalCode?: string;
  municipality?: string;
  region?: string;
  latitude?: number;
  longitude?: number;
  confidence?: number;
  numberMatches?: boolean;
  municipalityMatches?: boolean;
  inOwnCopy?: boolean;
  cadastreAddress?: string;
  use?: string;
  dwellings?: number;
  yearBuilt?: number;
}

export interface AddressCandidatesData {
  query?: { text?: string; street?: string; number?: number; municipality?: string; postalCode?: string };
  candidates: AddressCandidate[] | null;
  attribution?: string;
}

export interface RiskItem {
  key: string;
  level: string;
  summary: string;
}

export interface RisksAtAddress {
  reference: string;
  country: string;
  address: string;
  layer: string;
  items: RiskItem[];
  attribution: string;
}

export interface UnitPart {
  use?: string;
  floor?: string;
  door?: string;
  area?: number;
}

export interface Unit {
  reference: string;
  staircase?: string;
  floor?: string;
  door?: string;
  use?: string;
  area?: number;
  privateArea?: number;
  commonArea?: number;
  parts?: UnitPart[];
  description?: string;
  ownershipShare?: number;
  yearBuilt?: number;
  address?: string;
}

export interface Construction {
  staircase?: string;
  floor?: string;
  door?: string;
  use?: string;
  area?: number;
  description?: string;
}

export interface UnitsPageData {
  reference: string;
  address?: string;
  postalCode?: string;
  municipality?: string;
  region?: string;
  mainUse?: string;
  totalArea?: number;
  yearBuilt?: number;
  unitCount?: number;
  propertyUnitCount?: number;
  units: Unit[] | null;
  constructions?: Construction[] | null;
  truncated?: boolean;
  nextCursor?: string;
  dataSource?: string;
  dataDate?: string;
  attribution?: string;
}

export interface ResolveCandidate {
  country: string;
  kind: string;
  normalized: string;
  confidence: number;
  supported: boolean;
}

export interface ResolveData {
  input: string;
  candidates: ResolveCandidate[] | null;
  ambiguous: boolean;
}

export interface PolygonData {
  reference: string;
  country?: string;
  centroid?: { latitude: number; longitude: number };
  area?: number;
  geojson?: unknown;
  officialRecordUrl?: string;
  cadastreUrl?: string;
  googleMapsUrl?: string;
}

export interface TerrainSource {
  name: string;
  provider: string;
  license: string;
  attribution: string;
  url: string;
  resolution?: string;
  edition?: string;
}

export interface TerrainSite {
  code: string;
  name: string;
  type?: string;
  designation?: string;
  country: string;
  overlapPct: number | null;
}

export interface ClimatePeriod {
  startYear: number;
  endYear: number;
  meanTempC?: number;
  annualPrecipMm?: number;
  frostDaysPerYear?: number;
  hotDaysPerYear?: number;
}

export interface TerrainData {
  reference: string;
  country: string;
  relief: {
    status: "ok" | "no_data" | "unavailable";
    elevationM?: { mean: number; min: number; max: number };
    slope?: {
      meanPct: number;
      meanDeg: number;
      maxPct: number;
      class: string;
      maxClass: string;
      shareOver10Pct: number;
      classesPct: Record<string, number>;
    };
    aspect?: {
      dominant: string;
      dominantSharePct: number;
      meanDeg: number | null;
      flatSharePct: number;
      sectorsPct: Record<string, number>;
    };
    sample?: { method: string; cells: number; resolutionM: number };
    source: TerrainSource;
  };
  protectedAreas: {
    status: "ok" | "no_data" | "unavailable";
    intersects?: boolean;
    inside?: boolean;
    maxOverlapPct?: number | null;
    natura2000?: TerrainSite[];
    national?: TerrainSite[];
    method?: string;
    sources: TerrainSource[];
  };
  climate?: {
    status: "ok" | "no_data" | "unavailable";
    baseline?: ClimatePeriod;
    recent?: ClimatePeriod;
    change?: {
      meanTempC?: number;
      annualPrecipMm?: number;
      annualPrecipPct?: number;
      frostDaysPerYear?: number;
      hotDaysPerYear?: number;
    };
    frostThresholdC?: number;
    hotThresholdC?: number;
    cell?: { lat: number; lng: number; resolutionDeg: number };
    source?: TerrainSource;
  };
  calculatedAt: string;
  provenance: string;
}

export interface GroundMotionData {
  reference: string;
  country: string;
  status: "ok" | "no_data" | "unavailable";
  reason?: "no_reflectors" | "outside_coverage" | "parcel_too_large";
  period: { from: string; to: string; label: string };
  groundMotion?: {
    class: string;
    worstClass: string;
    vertical: {
      meanMmYear: number;
      maxSubsidenceMmYear: number;
      maxUpliftMmYear: number;
      stdMmYear?: number;
      accelerationMmYear2?: number;
      rmseMm?: number;
    };
    eastWest?: { meanMmYear: number; stdMmYear?: number };
    yearlyDisplacement?: Array<{ year: number; mm: number }>;
    cellsWithData: number;
    cellsConsidered: number;
    coveragePct: number;
    basis: "parcel" | "surroundings";
    cellSizeM: number;
  };
  source: TerrainSource;
  calculatedAt: string;
  provenance: string;
}

export interface SolarData {
  available: boolean;
  status: string;
  annualProductionKwh: number;
  installableKw: number;
  potentialKw?: number;
  mounting?: string;
  annualSavingsEur: number;
  paybackYears: number;
  co2AvoidedKg: number;
  irradiationKwhM2: number;
  solarGrade: number;
  optimalOrientation?: string;
  tiltAngleDeg?: number;
  installationCostEur?: number;
  source?: string;
  economics?: { note?: string };
}

export type AgroData = Record<string, unknown>;

export interface MarketData {
  available: boolean;
  status?: string;
  estimatedPriceEur?: number;
  pricePerM2Eur?: number;
  salesCount?: number;
  lastSaleDate?: string;
  granularity?: string;
  source?: string;
  message?: string;
  dataQuality?: string;
  updatedAt?: string;
  zonePrices?: ZonePrices;
  cropPrices?: CropLandPrice[];
  priceNote?: string;
}

export interface CropLandPrice {
  cropGroup: string;
  cropGroupName?: string;
  landUseCodes?: string[];
  basis?: string;
  areaHa?: number;
  pricePerHaEur: number;
  salesCount?: number;
  level?: string;
  zone?: string;
  period?: string;
}

export interface OfficialZonePrice {
  pricePerM2Eur: number;
  pricePerHaEur?: number;
  statistic: string;
  authority: string;
  period: string;
}

export interface ZonePrices {
  zone: string;
  zoneLevel: string;
  municipality?: string;
  urban?: OfficialZonePrice;
  rural?: OfficialZonePrice;
}

export interface ScoreData {
  score: number;
  rating: string;
  recommendation?: string;
  components?: Record<string, number>;
  availableComponents?: Record<string, boolean>;
  riskFactors?: string[];
  opportunityFactors?: string[];
  cappedByFloodRisk?: boolean;
}

export interface ValueHistoryEntry {
  id?: string;
  reference?: string;
  country?: string;
  cadastralValueEur?: number;
  area?: number;
  use?: string;
  capturedOn?: string;
  source?: string;
  createdAt?: string;
}

export interface ValueHistoryData {
  reference: string;
  country: string;
  entries: ValueHistoryEntry[] | null;
  totalEntries: number;
  areaChangePct: number | null;
}

export interface CompareItem {
  reference: string;
  country: string;
  parcel?: Partial<ParcelData>;
  solar?: Partial<SolarData>;
  agriculture?: {
    available?: boolean;
    status?: string;
    isAgricultural?: boolean;
    landUse?: string;
    cropGroup?: string;
    crop?: string;
    areaHa?: number;
  };
  score?: {
    available?: boolean;
    score?: number;
    rating?: string;
  };
  error?: string;
}

export interface CompareData {
  parcels: CompareItem[];
  total: number;
}

export type Place =
  | { reference: string; country?: string }
  | { lat: number; lng: number; country: string };

export interface LicensedSource {
  id?: string;
  name: string;
  basis?: string;
  territory?: string;
  year?: number;
  licence?: string;
  url?: string;
  dataDate?: string;
  updatedOn?: string;
}

export interface LicensedAnswer {
  notice?: string;
  attribution?: string;
  sources?: LicensedSource[] | null;
}

export interface OfficialLabel {
  code?: string;
  name?: string;
}

export interface Building {
  id: string;
  inRegister?: boolean;
  use?: string;
  officialUse?: OfficialLabel;
  condition?: string;
  height?: number;
  floorsAboveGround?: number;
  floorsBelowGround?: number;
  yearBuilt?: number;
  renovationYear?: number;
  dwellings?: number;
  footprint?: number;
  builtArea?: number;
  shareInside?: number;
  estimates?: { height?: number; floorsAboveGround?: number };
  sources: Record<string, string>;
  geometry?: unknown;
}

export interface ParcelBuildings extends LicensedAnswer {
  reference: string;
  country: string;
  latitude: number;
  longitude: number;
  parcelArea?: number;
  summary: {
    buildings: number;
    notInRegister?: number;
    footprint: number;
    coveredShare: number;
    builtArea?: number;
    dwellings?: number;
    floorsAboveGround?: number;
    height?: number;
    oldestYear?: number;
    newestYear?: number;
    renovationYear?: number;
  };
  buildings: Building[] | null;
}

export interface PlanningLimits {
  maxFloors?: number;
  maxHeight?: number;
  maxFloorAreaRatio?: number;
  maxSiteCoverage?: number;
  maxFloorArea?: number;
  minPlotArea?: number;
}

export interface PlanningPlan {
  id: string;
  name?: string;
  type?: string;
  approvedOn?: string;
  inForceSince?: string;
  expiresOn?: string;
}

export interface PlanningZone {
  id: string;
  level: string;
  code: string;
  name?: string;
  landClass?: string;
  use?: string;
  officialClass?: OfficialLabel;
  share: number;
  area?: number;
  limits?: PlanningLimits;
  plan?: PlanningPlan;
  documentUrl?: string;
}

export interface Planning extends LicensedAnswer {
  reference?: string;
  country: string;
  latitude: number;
  longitude: number;
  area?: number;
  landClasses: Array<{ landClass: string; share: number }> | null;
  zones: PlanningZone[] | null;
}

export interface EnergyRatings {
  mostFrequent?: string;
  best?: string;
  worst?: string;
}

export interface EnergyCertificate {
  registrationNumber?: string;
  issuedOn?: string;
  expiresOn?: string;
  status?: string;
  energyRating?: string;
  emissionsRating?: string;
  primaryEnergy?: number;
  emissions?: number;
  stage?: string;
  use?: string;
  area?: number;
  builtYear?: number;
  reason?: string;
  unit?: { reference?: string; stair?: string; floor?: string; door?: string };
  coveredUnits?: number;
  linkedBy: string;
}

export interface Energy extends LicensedAnswer {
  reference: string;
  country: string;
  summary: {
    certificates: number;
    units: number;
    latestIssuedOn?: string;
    energyRating?: EnergyRatings;
    emissionsRating?: EnergyRatings;
  };
  certificates: EnergyCertificate[] | null;
}

export interface CropName {
  group: string;
  name: string;
}

export interface DeclaredCrop extends CropName {
  code: string;
  officialName?: string;
  areaHa: number;
  share: number;
}

export interface CropCampaign {
  year: number;
  status: "declared" | "notDeclared" | "notResponding";
  declaredShare?: number;
  mainCrop?: CropName;
  crops?: DeclaredCrop[];
}

export interface CropHistory extends LicensedAnswer {
  reference: string;
  country: string;
  territory?: string;
  surface: number;
  from: number;
  to: number;
  summary: {
    campaigns: number;
    declaredCampaigns: number;
    differentMainCrops: number;
    mainCrops: Array<CropName & { campaigns: number; lastYear: number }> | null;
    latestMainCrop?: CropName & { since: number };
    permanentGrasslandSince?: number;
  };
  campaigns: CropCampaign[];
}

export interface CropHistoryQuery {
  country?: string;
  from?: number;
  to?: number;
  lang?: CropLanguage;
}

export interface ParcelCrop extends DeclaredCrop {
  year: number;
  irrigated?: boolean;
  organic?: boolean;
  sigpac?: string[];
}

export interface ParcelCrops extends LicensedAnswer {
  reference: string;
  country: string;
  surface: number;
  status: "declared" | "notDeclared";
  declaredShare: number;
  mainCrop?: CropName;
  crops: ParcelCrop[];
}

export interface ParcelCropsQuery {
  country?: string;
  lang?: CropLanguage;
}

export interface BuildingPermit {
  id: string;
  type: (typeof PERMIT_TYPES)[number];
  status: (typeof PERMIT_STATUSES)[number];
  work?: string;
  use?: string;
  authorisedOn?: string;
  startedOn?: string;
  completedOn?: string;
  dwellings?: number;
  newArea?: number;
  demolishedArea?: number;
  storeys?: number;
  landArea?: number;
  company?: { name: string; siren: string };
  references?: string[] | null;
  address?: string;
  municipality?: string;
  position: "parcel" | "approximate";
  distance?: number;
}

export interface PermitTally {
  name: string;
  permits: number;
  dwellings: number;
  newArea: number;
}

export interface BuildingPermits extends LicensedAnswer {
  reference?: string;
  country: string;
  latitude: number;
  longitude: number;
  radius: number;
  onParcel?: { matches: number; permits: BuildingPermit[] | null };
  matches: number;
  nearby: BuildingPermit[] | null;
  nextCursor?: string;
  summary: {
    dwellings: number;
    newArea: number;
    types: PermitTally[] | null;
    statuses: PermitTally[] | null;
  };
  coverage: { from: string; to: string; published: string };
}

export type BuildingPermitsQuery = {
  radius?: number;
  type?: string[];
  status?: string[];
  from?: string;
  to?: string;
  registeredSince?: string;
  minDwellings?: number;
  companiesOnly?: boolean;
  sort?: "distance" | "date" | "dwellings" | "newArea";
  limit?: number;
  cursor?: string;
};

export type WeatherPeriod = { date: string } | { from: string; to: string };

export type MeasuredWeather = "rainMm" | "maxGustKmh" | "maxTemperatureC" | "minTemperatureC" | "snowDepthCm";

export type EstimatedWeather = "rainMm" | "maxWindKmh" | "maxTemperatureC" | "minTemperatureC";

export interface WeatherHighlight {
  value: number;
  date?: string;
  stationId?: string;
  days: number;
}

export interface WeatherDay {
  date: string;
  measured: Partial<Record<MeasuredWeather, { value: number; stationId: string }>>;
  estimated: Partial<Record<EstimatedWeather, number>>;
}

export interface WeatherStation {
  id: string;
  name: string;
  latitude: number;
  longitude: number;
  altitude?: number;
  distance: number;
  rainDay: string;
}

export interface Weather extends LicensedAnswer {
  reference?: string;
  country: string;
  latitude: number;
  longitude: number;
  from: string;
  to: string;
  measurements: string;
  summary: {
    measured: Partial<Record<MeasuredWeather, WeatherHighlight>>;
    estimated: Partial<Record<EstimatedWeather, WeatherHighlight>>;
  };
  days: WeatherDay[] | null;
  stations: WeatherStation[] | null;
}

export type GridQuery = { country?: string; radius?: number; minFreeCapacity?: number; limit?: number };

export type GridDirection = "generation" | "demand";

export interface GridCapacity {
  direction: GridDirection;
  voltage: number;
  free: number;
  occupied?: number;
  pending?: number;
  unit: string;
  reserved: boolean;
  faultLimited: boolean;
  dataDate: string;
}

export interface GridSubstation {
  id: string;
  country: string;
  name?: string;
  operator?: string;
  kind?: string;
  region?: string;
  municipality?: string;
  latitude: number;
  longitude: number;
  voltages: number[] | null;
  distance?: number;
  capacity: GridCapacity[] | null;
}

export interface GridLine {
  kind: string;
  operator?: string;
  voltages: number[] | null;
  distance: number;
  crossesParcel: boolean;
  lengthInside?: number;
}

export interface ParcelGrid extends LicensedAnswer {
  reference: string;
  country: string;
  latitude: number;
  longitude: number;
  radius: number;
  nearest: GridSubstation[] | null;
  nearestWithFreeCapacity: Record<GridDirection, GridSubstation | null>;
  lines: GridLine[] | null;
  capacityPublished: boolean;
}

export type EudrQuery = {
  country: string;
  geometry?: "polygon" | "point";
  producerName?: string;
  productionPlace?: string;
};

export interface EudrPlot extends LicensedAnswer {
  reference: string;
  country: string;
  areaHa: number;
  officialAreaHa?: number;
  areaCheck: string;
  shape: { polygons: number; points: number; holesSplit: number; crossingsFixed: boolean };
  forest: {
    signal: string;
    treeCover2020: { areaHa: number; percent: number };
    treeLossSince2021: { areaHa: number; byYear: Array<{ year: number; areaHa: number }> | null };
    lastYear: number;
  };
  geolocation: unknown;
}

export interface OfficialLandValue {
  id: string;
  pricePerM2: number;
  date: string;
  share: number;
  area?: number;
  development: string;
  uses: string[] | null;
  buildingTypes?: string[];
  officialUse: string;
  developmentCharges?: string;
  urbanRenewal?: string;
  standardPlot?: {
    area?: string;
    depth?: string;
    width?: string;
    storeys?: string;
    floorAreaRatio?: string;
    siteCoverage?: string;
    soilIndex?: string;
    grasslandIndex?: string;
  };
  zone?: string;
  zoneName?: string;
  municipality?: string;
  officialSheet?: string;
}

export interface Farmland {
  regionCode: string;
  regionName?: string;
  prices: Array<{ landType: string; pricePerHa: number; pricePerM2: number; year: number; level: string }> | null;
  rents: Array<{ landType: string; rentPerHaPerYear: number; year: number; level: string }> | null;
}

export interface LandValue extends LicensedAnswer {
  reference?: string;
  country: string;
  latitude: number;
  longitude: number;
  area?: number;
  currency: string;
  officialValues: OfficialLandValue[] | null;
  farmland?: Farmland;
}

export const SALE_PROPERTY_TYPES = [
  "house", "houses", "apartment", "apartments", "commercial", "farm_building", "outbuilding", "land", "new_build",
  "mixed", "other",
] as const;

export const SALE_LAND_USES = [
  "building_land", "farmland", "arable", "grassland", "garden", "orchard", "vineyard", "forest", "moor", "wetland",
  "water", "ground", "quarry", "transport", "other",
] as const;

export type SalesQuery = {
  radius?: number;
  propertyType?: string[];
  landUse?: string[];
  market?: "new" | "resale";
  from?: string;
  to?: string;
  minBuiltArea?: number;
  maxBuiltArea?: number;
  minLandArea?: number;
  maxLandArea?: number;
  limit?: number;
};

export interface SalesFigures {
  sales: number;
  medianPrice: number;
  medianPricePerM2: number;
  lowerQuartilePricePerM2: number;
  upperQuartilePricePerM2: number;
}

export interface SalesStatistic extends SalesFigures {
  propertyType: string;
  landUse?: string;
  areaBasis: string;
  years: Array<SalesFigures & { year: string }> | null;
}

export interface Sales extends LicensedAnswer {
  reference?: string;
  country: string;
  latitude: number;
  longitude: number;
  radius: number;
  currency: string;
  soldHere?: { matches: number; sales: Array<{ soldOn: string }> | null };
  matches: number;
  statistics: SalesStatistic[] | null;
  coverage: { from: string; to: string; published: string };
}

export interface ParcelHolder {
  id: string;
  siren?: string;
  name: string;
  legalForm: string;
  type: string;
  rights: string[] | null;
}

export interface ParcelCompanies extends LicensedAnswer {
  reference: string;
  country: string;
  companies: ParcelHolder[] | null;
  dataDate: string;
}

export const PARCEL_MAIN_USES = [
  "residential", "industrial", "office", "retail", "hospitality", "sports", "entertainment", "cultural", "healthcare",
  "religious", "public", "storage", "agricultural", "agroIndustrial", "vacant", "other",
] as const;

export const PARCEL_SORTS = ["reference", "dwellings", "builtArea", "parcelArea", "yearBuilt", "cropArea"] as const;

export type ParcelSearchPlace = {
  region?: string;
  municipality?: string;
  municipalityCode?: string;
  postalCode?: string;
  lat?: number;
  lng?: number;
  radius?: number;
};

export type ParcelLimits = Partial<Record<`min${string}` | `max${string}`, number>>;

export type ParcelFilters = ParcelSearchPlace & ParcelLimits & {
  mainUse?: string[];
  landType?: "urban" | "rural";
  built?: boolean;
  pool?: boolean;
  crop?: string[];
  irrigated?: boolean;
};

export type ParcelSearchPageQuery = { sort?: string; limit?: number; cursor?: string; lang?: string };

export interface FoundParcel {
  reference: string;
  country: string;
  address?: string;
  postalCode?: string;
  municipality?: string;
  region?: string;
  ruralPolygon?: string;
  ruralParcel?: string;
  placeName?: string;
  latitude?: number;
  longitude?: number;
  landType: string;
  mainUse?: string;
  yearBuilt?: number;
  renovationYear?: number;
  floors?: number;
  dwellings: number;
  units: number;
  parcelArea?: number;
  builtArea: number;
  areaByUse?: Record<string, number>;
  poolArea?: number;
  crops?: Array<{ cropCode: string; crop?: string; cropOriginal?: string; area: number }>;
  matchedCropArea?: number;
}

export interface ParcelSearchPage extends LicensedAnswer {
  country: string;
  count: number;
  items: FoundParcel[] | null;
  nextCursor?: string;
  quotaCut?: boolean;
  unitsSpent: number;
  dataDate?: string;
}

export interface ParcelSearchCount extends LicensedAnswer {
  country: string;
  municipalities: number;
  parcels: number;
  dwellings: number;
  builtArea: number;
  parcelArea?: number;
  cropArea?: number;
  unitsForAll: number;
  dataDate?: string;
}

export type AreaShape = { lat?: number; lng?: number; radius?: number; bbox?: number[]; polygon?: number[] };

export type AreaQuery = AreaShape & {
  country: string;
  geometry: "polygon" | "none";
  limit?: number;
  cursor?: string;
};

export interface ParcelInArea {
  reference: string;
  country: string;
  label?: string;
  latitude: number;
  longitude: number;
  measuredArea?: number;
  areaInside: number;
  shareInside?: number;
  geometryCut?: boolean;
  geometry?: unknown;
}

export interface ParcelsInArea extends LicensedAnswer {
  country: string;
  area: { shape: string; surface: number };
  total: number;
  count: number;
  items: ParcelInArea[] | null;
  nextCursor?: string;
  quotaCut?: boolean;
  unitsSpent: number;
}

export type FieldQuery = AreaShape & {
  country: string;
  crop?: string[];
  minAreaHa?: number;
  maxAreaHa?: number;
  irrigated?: boolean;
  organic?: boolean;
  sort?: "distance" | "area";
  geometry?: "point" | "polygon";
  limit?: number;
  cursor?: string;
  lang?: string;
};

export interface CropField {
  id: string;
  crop: { group: string; name: string; code: string; officialName?: string };
  year: number;
  areaHa: number;
  latitude: number;
  longitude: number;
  distance?: number;
  irrigated?: boolean;
  organic?: boolean;
  sigpac?: string;
  geometry?: unknown;
}

export interface CropFieldPage extends LicensedAnswer {
  country: string;
  latitude?: number;
  longitude?: number;
  radius?: number;
  bbox?: number[];
  matches: number;
  totalAreaHa: number;
  crops: Array<{ group: string; name: string; fields: number; areaHa: number }> | null;
  fields: CropField[] | null;
  count: number;
  unitsSpent: number;
  quotaCut?: boolean;
  nextCursor?: string;
  landUseOnly?: boolean;
}

export interface BatchRow {
  reference?: string;
  address?: string;
  country?: string;
}

export type BatchRequest = Partial<WeatherPeriod> & {
  references: BatchRow[];
  layers?: string[];
  country?: string;
};

export interface BatchResult {
  index: number;
  reference: string;
  address?: string;
  matchedAddress?: string;
  status: string;
  country?: string;
  units: number;
  layers?: Record<string, unknown>;
  layerErrors?: Record<string, string>;
  error?: string;
  similarAddresses?: Array<{ reference?: string; address: string }>;
}

export interface Batch {
  id: string;
  status: string;
  layers: string[];
  referenceCount: number;
  processed: number;
  succeeded: number;
  failed: number;
  unitsCharged: number;
  unitsReturned: number;
  createdAt: string;
  completedAt?: string;
  summary?: Record<string, Record<string, Record<string, number>>>;
  results: BatchResult[];
  nextCursor?: string;
}

export type BatchPage = { limit?: number; cursor?: string };

export type BatchFileFormat = "csv" | "geojson";

export interface ApiErrorResponse {
  success: false;
  code?: string;
  message?: string;
  error?: string;
  details?: unknown;
  data?: unknown;
}

export interface ServerConfig {
  apiKey: string;
  apiUrl: string;
  timeout: number;
  userAgent?: string;
}
