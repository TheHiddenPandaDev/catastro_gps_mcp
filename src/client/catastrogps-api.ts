import type {
  Quota,
  ServerConfig,
  ApiResponse,
  BuildingPermits,
  BuildingPermitsQuery,
  ParcelData,
  PolygonData,
  SolarData,
  TerrainData,
  GroundMotionData,
  AgroData,
  MarketData,
  ScoreData,
  ValueHistoryData,
  CompareData,
  CoordinatesSearchData,
  AddressCandidatesData,
  RisksAtAddress,
  UnitsPageData,
  ResolveData,
  SubparcelsData,
  SIGPACData,
  CropCatalogData,
  NeighborsData,
  ProvincesData,
  MunicipalitiesData,
  StreetsData,
  Place,
  ParcelBuildings,
  Planning,
  Energy,
  CropHistory,
  CropHistoryQuery,
  Weather,
  WeatherPeriod,
  ParcelGrid,
  GridQuery,
  EudrPlot,
  EudrQuery,
  LandValue,
  Sales,
  SalesQuery,
  ParcelCompanies,
  ParcelCrops,
  ParcelCropsQuery,
  ParcelFilters,
  ParcelSearchPage,
  ParcelSearchPageQuery,
  ParcelSearchCount,
  CropFieldPage,
  FieldQuery,
  ParcelsInArea,
  AreaQuery,
  Batch,
  BatchFileFormat,
  BatchPage,
  BatchRequest,
  ApiErrorResponse,
} from "../types/index.js";
import { USER_AGENT } from "../version.js";

export interface ApiErrorExtras {
  quota?: Quota;
  retryAfterSeconds?: number;
}

export class CatastroGPSApiError extends Error {
  public readonly quota?: Quota;
  public readonly retryAfterSeconds?: number;

  constructor(
    public readonly code: string,
    message: string,
    public readonly status: number,
    public readonly details?: unknown,
    extras: ApiErrorExtras = {},
  ) {
    super(message);
    this.name = "CatastroGPSApiError";
    this.quota = extras.quota;
    this.retryAfterSeconds = extras.retryAfterSeconds;
  }

  get resetsAt(): string | undefined {
    return this.quota?.resetsAt;
  }
}

type QueryValue = string | number | boolean | readonly (string | number)[] | undefined;

type QueryParams = Record<string, QueryValue>;

export type { Quota };

function numberHeader(headers: Headers, name: string): number | undefined {
  const raw = headers.get(name);
  if (raw === null || raw.trim() === "") return undefined;
  const value = Number(raw);
  return Number.isFinite(value) ? value : undefined;
}

function readOverage(headers: Headers): Quota["overage"] {
  const flag = headers.get("X-Quota-Overage");
  if (flag === null) return undefined;
  return {
    enabled: flag.trim().toLowerCase() === "on",
    balanceEur: numberHeader(headers, "X-Quota-Balance"),
    unitPriceEur: numberHeader(headers, "X-Quota-Overage-Unit-Price"),
    unitsLeft: numberHeader(headers, "X-Quota-Overage-Remaining"),
  };
}

function readPerMinute(headers: Headers): Quota["perMinute"] {
  if (!headers.has("X-RateLimit-Limit") && !headers.has("X-RateLimit-Remaining")) return undefined;
  return {
    limit: numberHeader(headers, "X-RateLimit-Limit"),
    remaining: numberHeader(headers, "X-RateLimit-Remaining"),
    resetSeconds: numberHeader(headers, "X-RateLimit-Reset"),
  };
}

function readFincaCap(headers: Headers): Quota["fincaCap"] {
  const cap = numberHeader(headers, "X-Quota-Finca-Cap");
  if (cap === undefined) return undefined;
  return { cap, used: numberHeader(headers, "X-Quota-Finca-Cap-Used") };
}

function readFreeTries(headers: Headers): Quota["freeTries"] {
  const limit = numberHeader(headers, "X-Trials-Limit");
  if (limit === undefined) return undefined;
  return { limit, used: numberHeader(headers, "X-Trials-Used") };
}

export function readQuota(headers: Headers): Quota | undefined {
  const quota: Quota = {};
  const plan = headers.get("X-Quota-Tier");
  if (plan !== null) quota.plan = plan;
  const limit = numberHeader(headers, "X-Quota-Limit");
  if (limit !== undefined) quota.limit = limit;
  const remaining = numberHeader(headers, "X-Quota-Remaining");
  if (remaining !== undefined) quota.remaining = remaining;
  const resetsAt = headers.get("X-Quota-Reset");
  if (resetsAt !== null) quota.resetsAt = resetsAt;
  const overage = readOverage(headers);
  if (overage) quota.overage = overage;
  const perMinute = readPerMinute(headers);
  if (perMinute) quota.perMinute = perMinute;
  const fincaCap = readFincaCap(headers);
  if (fincaCap) quota.fincaCap = fincaCap;
  const freeTries = readFreeTries(headers);
  if (freeTries) quota.freeTries = freeTries;
  return Object.keys(quota).length > 0 ? quota : undefined;
}

function retryAfterSeconds(headers: Headers): number | undefined {
  const value = numberHeader(headers, "Retry-After");
  return value !== undefined && value > 0 ? value : undefined;
}

async function readJson<T>(response: Response): Promise<T> {
  return (await response.json()) as T;
}

export class CatastroGPSClient {
  private readonly apiKey: string;
  private readonly baseUrl: string;
  private readonly timeout: number;
  private readonly userAgent: string;
  public lastQuota?: Quota;

  constructor(config: ServerConfig) {
    this.apiKey = config.apiKey;
    this.baseUrl = config.apiUrl.replace(/\/$/, "");
    this.timeout = config.timeout;
    this.userAgent = config.userAgent ?? USER_AGENT;
  }

  private buildUrl(path: string, params?: QueryParams): string {
    const url = new URL(`${this.baseUrl}${path}`);
    for (const [key, value] of Object.entries(params ?? {})) {
      const text = value === undefined ? "" : String(value);
      if (text !== "") url.searchParams.set(key, text);
    }
    return url.toString();
  }

  private async send<T>(method: "GET" | "POST", path: string, params?: QueryParams, body?: unknown): Promise<T> {
    const { content, quota } = await this.request(method, path, readJson<T>, params, body);
    if (quota && content && typeof content === "object") return { ...content, quota };
    return content;
  }

  private async request<T>(
    method: "GET" | "POST",
    path: string,
    read: (response: Response) => Promise<T>,
    params?: QueryParams,
    body?: unknown,
  ): Promise<{ content: T; quota?: Quota }> {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), this.timeout);
    const headers: Record<string, string> = {
      "X-API-Key": this.apiKey,
      Accept: "application/json",
      "User-Agent": this.userAgent,
    };
    if (body !== undefined) {
      headers["Content-Type"] = "application/json";
    }

    try {
      const response = await fetch(this.buildUrl(path, params), {
        method,
        headers,
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: controller.signal,
      });

      const quota = readQuota(response.headers);
      if (quota) this.lastQuota = quota;

      if (!response.ok) {
        const errorBody = (await response.json().catch(() => ({}))) as Partial<ApiErrorResponse>;
        throw new CatastroGPSApiError(
          errorBody.code || `HTTP_${response.status}`,
          errorBody.message || errorBody.error || `API returned ${response.status}`,
          response.status,
          errorBody.details ?? errorBody.data,
          { quota, retryAfterSeconds: retryAfterSeconds(response.headers) },
        );
      }

      return { content: await read(response), quota };
    } catch (error) {
      if (error instanceof CatastroGPSApiError) throw error;
      if (error instanceof Error && error.name === "AbortError") {
        throw new CatastroGPSApiError("MCP_TIMEOUT", "Request timed out", 408);
      }
      throw new CatastroGPSApiError(
        "MCP_NETWORK",
        `Network error: ${error instanceof Error ? error.message : "unknown"}`,
        0,
      );
    } finally {
      clearTimeout(timeoutId);
    }
  }

  private parcelPath(reference: string, suffix = ""): string {
    return `/v1/parcels/${encodeURIComponent(reference)}${suffix}`;
  }

  private batchPath(id: string): string {
    return `/v1/batch/${encodeURIComponent(id)}`;
  }

  private about<T>(place: Place, topic: string, params: QueryParams = {}): Promise<T> {
    if ("reference" in place) {
      return this.send("GET", this.parcelPath(place.reference, `/${topic}`), { country: place.country, ...params });
    }
    return this.send("GET", `/v1/search/${topic}`, { ...place, ...params });
  }

  async probeKey(): Promise<void> {
    await this.send("GET", "/v1/locations/municipalities");
  }

  async getParcelByReference(reference: string, country?: string, lang?: string): Promise<ApiResponse<ParcelData>> {
    return this.send("GET", this.parcelPath(reference), { country, lang });
  }

  async getSubparcels(reference: string, country?: string, lang?: string): Promise<ApiResponse<SubparcelsData>> {
    return this.send("GET", this.parcelPath(reference, "/subparcels"), { country, lang });
  }

  async getSIGPAC(reference: string, country?: string, lang?: string): Promise<ApiResponse<SIGPACData>> {
    return this.send("GET", this.parcelPath(reference, "/sigpac"), { country, lang });
  }

  async getNeighbors(reference: string, country?: string): Promise<ApiResponse<NeighborsData>> {
    return this.send("GET", this.parcelPath(reference, "/neighbors"), { country });
  }

  async getCropCatalog(lang?: string): Promise<ApiResponse<CropCatalogData>> {
    return this.send("GET", "/v1/reference/crops", { lang });
  }

  async listProvinces(): Promise<ApiResponse<ProvincesData>> {
    return this.send("GET", "/v1/locations/provinces");
  }

  async listMunicipalities(region: string): Promise<ApiResponse<MunicipalitiesData>> {
    return this.send("GET", "/v1/locations/municipalities", { region });
  }

  async listStreets(region: string, municipality: string, name?: string): Promise<ApiResponse<StreetsData>> {
    return this.send("GET", "/v1/locations/streets", { region, municipality, name });
  }

  async getParcelByCoordinates(lat: number, lng: number, country?: string): Promise<ApiResponse<CoordinatesSearchData>> {
    return this.send("GET", "/v1/search/coordinates", { lat, lng, country });
  }

  async searchAddressCandidates(address: string, country?: string, limit?: number): Promise<ApiResponse<AddressCandidatesData>> {
    return this.send("GET", "/v1/search/address/candidates", { q: address, country, limit });
  }

  async getRisksAtAddress(address: string, country?: string): Promise<ApiResponse<RisksAtAddress>> {
    return this.send("GET", "/v1/search/risks", { address, country });
  }

  async getUnits(reference: string, country?: string, cursor?: string): Promise<ApiResponse<UnitsPageData>> {
    return this.send("GET", this.parcelPath(reference, "/units"), { country, cursor });
  }

  async resolve(text: string, hint?: string): Promise<ApiResponse<ResolveData>> {
    return this.send("GET", "/v1/resolve", { q: text, hint });
  }

  async getPolygon(reference: string, country?: string): Promise<ApiResponse<PolygonData>> {
    return this.send("GET", this.parcelPath(reference, "/polygon"), { country });
  }

  async getSolarPotential(reference: string, country?: string): Promise<ApiResponse<SolarData>> {
    return this.send("GET", this.parcelPath(reference, "/solar"), { country });
  }

  async getTerrain(reference: string, country?: string, point?: { lat: number; lng: number }): Promise<ApiResponse<TerrainData>> {
    return this.send("GET", this.parcelPath(reference, "/terrain"), { country, lat: point?.lat, lng: point?.lng });
  }

  async getGroundMotion(reference: string, country?: string, point?: { lat: number; lng: number }): Promise<ApiResponse<GroundMotionData>> {
    return this.send("GET", this.parcelPath(reference, "/ground-motion"), { country, lat: point?.lat, lng: point?.lng });
  }

  async getAgriculture(reference: string, country?: string): Promise<ApiResponse<AgroData>> {
    return this.send("GET", this.parcelPath(reference, "/agriculture"), { country });
  }

  async getMarketData(reference: string, country?: string): Promise<ApiResponse<MarketData>> {
    return this.send("GET", this.parcelPath(reference, "/market"), { country });
  }

  async getInvestmentScore(reference: string, country?: string): Promise<ApiResponse<ScoreData>> {
    return this.send("GET", this.parcelPath(reference, "/score"), { country });
  }

  async getValueHistory(reference: string, country?: string): Promise<ApiResponse<ValueHistoryData>> {
    return this.send("GET", this.parcelPath(reference, "/value-history"), { country });
  }

  async getBuildings(
    reference: string,
    country?: string,
    geometry?: "polygon",
  ): Promise<ApiResponse<ParcelBuildings>> {
    return this.send("GET", this.parcelPath(reference, "/buildings"), { country, geometry });
  }

  async getPlanning(place: Place): Promise<ApiResponse<Planning>> {
    return this.about(place, "planning");
  }

  async getEnergy(reference: string, country?: string): Promise<ApiResponse<Energy>> {
    return this.send("GET", this.parcelPath(reference, "/energy"), { country });
  }

  async getCropHistory(reference: string, query: CropHistoryQuery = {}): Promise<ApiResponse<CropHistory>> {
    return this.send("GET", this.parcelPath(reference, "/crop-history"), { ...query });
  }

  async getDeclaredCrops(reference: string, query: ParcelCropsQuery = {}): Promise<ApiResponse<ParcelCrops>> {
    return this.send("GET", this.parcelPath(reference, "/declared-crops"), { ...query });
  }

  async getBuildingPermits(place: Place, query: BuildingPermitsQuery = {}): Promise<ApiResponse<BuildingPermits>> {
    return this.about(place, "building-permits", query);
  }

  async getWeather(place: Place, period: WeatherPeriod): Promise<ApiResponse<Weather>> {
    return this.about(place, "weather", period);
  }

  async getGrid(reference: string, query: GridQuery = {}): Promise<ApiResponse<ParcelGrid>> {
    return this.send("GET", this.parcelPath(reference, "/grid"), query);
  }

  async getEudrPlot(reference: string, query: EudrQuery): Promise<ApiResponse<EudrPlot>> {
    return this.send("GET", this.parcelPath(reference, "/eudr"), query);
  }

  async getLandValue(place: Place): Promise<ApiResponse<LandValue>> {
    return this.about(place, "land-value");
  }

  async getSales(place: Place, query: SalesQuery = {}): Promise<ApiResponse<Sales>> {
    return this.about(place, "sales", query);
  }

  async getParcelCompanies(reference: string): Promise<ApiResponse<ParcelCompanies>> {
    return this.send("GET", this.parcelPath(reference, "/companies"), { country: "FR" });
  }

  async searchParcels(
    filters: ParcelFilters,
    page: ParcelSearchPageQuery = {},
  ): Promise<ApiResponse<ParcelSearchPage>> {
    return this.send("GET", "/v1/search/parcels", { ...filters, ...page });
  }

  async countParcels(filters: ParcelFilters): Promise<ApiResponse<ParcelSearchCount>> {
    return this.send("GET", "/v1/search/parcels/count", filters);
  }

  async searchFields(query: FieldQuery): Promise<ApiResponse<CropFieldPage>> {
    return this.send("GET", "/v1/search/fields", query);
  }

  async searchArea(query: AreaQuery): Promise<ApiResponse<ParcelsInArea>> {
    return this.send("GET", "/v1/search/area", query);
  }

  async startBatch(request: BatchRequest): Promise<ApiResponse<Batch>> {
    return this.send("POST", "/v1/batch", undefined, request);
  }

  async getBatch(id: string, page: BatchPage = {}): Promise<ApiResponse<Batch>> {
    return this.send("GET", this.batchPath(id), page);
  }

  async getBatchFile(id: string, format: BatchFileFormat): Promise<{ content: string; quota?: Quota }> {
    return this.request("GET", this.batchPath(id), (response) => response.text(), { format });
  }

  async compareParcels(parcels: Array<{ reference: string; country: string }>): Promise<ApiResponse<CompareData>> {
    return this.send("POST", "/v1/parcels/compare", undefined, {
      parcels: parcels.map((parcel) => ({ reference: parcel.reference, country: parcel.country })),
    });
  }
}
