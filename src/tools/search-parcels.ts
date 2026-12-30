import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { CatastroGPSClient } from "../client/catastrogps-api.js";
import {
  CROP_LANGUAGES,
  PARCEL_MAIN_USES,
  PARCEL_SORTS,
  type FoundParcel,
  type ParcelFilters,
  type ParcelLimits,
  type ParcelSearchCount,
  type ParcelSearchPlace,
} from "../types/index.js";
import { latitudeInput, longitudeInput } from "./place.js";
import {
  compact,
  credits,
  errorResult,
  firstOf,
  handleToolError,
  jsonResult,
  notListed,
  readOnlyTool,
  triableFrom,
} from "./shared.js";

const DEFAULT_LIMIT = 5;
const MAX_LIMIT = 20;
const MAX_CROPS = 5;
const MAX_RADIUS_M = 50000;
const COUNT_UNITS = 1;

const MEASURES = {
  year_built: "YearBuilt",
  renovation_year: "RenovationYear",
  floors: "Floors",
  dwellings: "Dwellings",
  units: "Units",
  parcel_area_m2: "ParcelArea",
  built_area_m2: "BuiltArea",
  residential_area_m2: "ResidentialArea",
  industrial_area_m2: "IndustrialArea",
  office_area_m2: "OfficeArea",
  retail_area_m2: "RetailArea",
  hospitality_area_m2: "HospitalityArea",
  storage_area_m2: "StorageArea",
  pool_area_m2: "PoolArea",
  crop_area_ha: "CropAreaHa",
} as const;

type Measure = keyof typeof MEASURES;
type Bounds = Partial<Record<Measure, number>>;

type SearchInput = {
  region?: string;
  municipality?: string;
  municipality_code?: string;
  postal_code?: string;
  latitude?: number;
  longitude?: number;
  radius_m?: number;
};

function measureInput(measure: string) {
  const amount = z.number().min(0);
  return (measure === "crop_area_ha" ? amount : amount.int()).optional();
}

function boundsInput(describe: string) {
  const measures = Object.keys(MEASURES).map((measure) => [measure, measureInput(measure)]);
  const shape = Object.fromEntries(measures) as Record<Measure, ReturnType<typeof measureInput>>;
  return z.object(shape).strict().optional().describe(describe);
}

function placeOf(input: SearchInput): ParcelSearchPlace | undefined {
  const circle = [input.latitude, input.longitude, input.radius_m];
  const started = circle.some((part) => part !== undefined);
  const complete = circle.every((part) => part !== undefined);
  const named = Boolean(input.region || input.municipality || input.municipality_code || input.postal_code);
  if (started ? !complete : !named) return undefined;
  return {
    region: input.region,
    municipality: input.municipality,
    municipalityCode: input.municipality_code,
    postalCode: input.postal_code,
    lat: input.latitude,
    lng: input.longitude,
    radius: input.radius_m,
  };
}

function limitsOf(side: "min" | "max", bounds: Bounds = {}): ParcelLimits {
  return Object.fromEntries(
    Object.entries(bounds).map(([measure, amount]) => [`${side}${MEASURES[measure as Measure]}`, amount]),
  );
}

function describeCount(count: ParcelSearchCount): Record<string, unknown> {
  return compact({
    municipalities: count.municipalities,
    parcels: count.parcels,
    dwellings: count.dwellings,
    built_area_m2: count.builtArea,
    parcel_area_m2: count.parcelArea,
    crop_area_m2: count.cropArea,
    units_to_list_all: count.unitsForAll,
  });
}

function describeParcel(parcel: FoundParcel): Record<string, unknown> {
  const crops = firstOf(parcel.crops, MAX_CROPS);
  return compact({
    reference: parcel.reference,
    address: parcel.address,
    postal_code: parcel.postalCode,
    municipality: parcel.municipality,
    region: parcel.region,
    rural_polygon: parcel.ruralPolygon,
    rural_parcel: parcel.ruralParcel,
    place_name: parcel.placeName,
    latitude: parcel.latitude,
    longitude: parcel.longitude,
    land_type: parcel.landType,
    main_use: parcel.mainUse,
    construction_year: parcel.yearBuilt,
    renovation_year: parcel.renovationYear,
    floors: parcel.floors,
    dwellings: parcel.dwellings,
    units: parcel.units,
    parcel_area_m2: parcel.parcelArea,
    built_area_m2: parcel.builtArea,
    area_by_use_m2: parcel.areaByUse,
    pool_area_m2: parcel.poolArea,
    crops: parcel.crops && crops.shown.map(({ crop, cropCode, area }) => ({ crop: crop ?? cropCode, area_m2: area })),
    crops_left_out: crops.leftOut,
    searched_crop_area_m2: parcel.matchedCropArea,
  });
}

export function registerSearchParcels(server: McpServer, client: CatastroGPSClient): void {
  server.registerTool(
    "search_parcels",
    {
      ...readOnlyTool("Search Spanish Parcels by Filters"),
      description:
        "Find parcels in Spain that meet conditions: main use, year built, renovation, dwellings, floors, areas, " +
        "swimming pool, bare land, crop. For example, apartment buildings of more than 20 dwellings built before " +
        "1980 in Zaragoza, or olive groves of more than 5 hectares in Jaén. Say where to search: a province, a " +
        "municipality, a postcode or a circle. Spain only, without the Basque Country and Navarre. total counts " +
        "every parcel that matches; parcels lists the first ones and parcels_left_out says how many are missing. " +
        `No owner names. ${triableFrom("Growth")} Costs ${COUNT_UNITS} unit for the count plus 5 units per parcel ` +
        "listed; limit=0 only counts.",
      inputSchema: z.object({
        region: z.string().min(1).optional().describe("Province: name (Jaén) or two-digit code (23)"),
        municipality: z
          .string()
          .min(1)
          .optional()
          .describe("Municipality name. Add region when several share the name"),
        municipality_code: z
          .string()
          .regex(/^\d{5}$/)
          .optional()
          .describe("Five-digit official (INE) municipality code, e.g. 28079 for Madrid"),
        postal_code: z
          .string()
          .regex(/^\d{5}$/)
          .optional()
          .describe("Five-digit postcode. Rural land has none"),
        latitude: latitudeInput().optional().describe("Latitude of the centre of a circle, WGS84"),
        longitude: longitudeInput().optional().describe("Longitude of the centre of a circle, WGS84"),
        radius_m: z.number().positive().max(MAX_RADIUS_M).optional().describe("Radius of the circle, up to 50000 m"),
        main_uses: z
          .array(z.enum(PARCEL_MAIN_USES))
          .min(1)
          .optional()
          .describe("Main use of the property: the one with most built area. One or several"),
        land_type: z.enum(["urban", "rural"]).optional().describe("rural also reaches land without buildings"),
        built: z.boolean().optional().describe("true: something is built. false: plots and bare land"),
        pool: z.boolean().optional().describe("true: only parcels with a swimming pool"),
        minimum: boundsInput("Lowest value of each measure, as in {\"dwellings\": 20}. crop_area_ha needs crops"),
        maximum: boundsInput("Highest value of each measure, as in {\"year_built\": 1979}. crop_area_ha needs crops"),
        crops: z
          .array(z.string().min(1))
          .min(1)
          .optional()
          .describe("Crops recorded by the cadastre on rural land: olive, vineyard, almond, arable, forest…"),
        irrigated: z.boolean().optional().describe("Only irrigated crops, or only the others. Needs crops"),
        sort: z
          .enum(PARCEL_SORTS)
          .optional()
          .describe("reference (default); the largest first by dwellings, builtArea, parcelArea or cropArea; or the " +
            "oldest first with yearBuilt"),
        limit: z
          .number()
          .int()
          .min(0)
          .max(MAX_LIMIT)
          .optional()
          .describe(`Parcels to list, 0 to ${MAX_LIMIT} (default ${DEFAULT_LIMIT}). Each one costs 5 units`),
        cursor: z
          .string()
          .min(1)
          .optional()
          .describe("next_cursor of the previous answer, with the same filters and sort, to list the next parcels"),
        lang: z.enum(CROP_LANGUAGES).optional().describe("Language of crop names (default English)"),
      }).strict(),
    },
    async (input) => {
      const place = placeOf(input);
      if (!place) {
        return errorResult(
          "MCP_007",
          "Say where to search: 'region', 'municipality', 'municipality_code', 'postal_code', or a circle with " +
            "'latitude', 'longitude' and 'radius_m'.",
        );
      }
      const { sort, cursor, lang, limit = DEFAULT_LIMIT } = input;
      const filters: ParcelFilters = {
        ...place,
        mainUse: input.main_uses,
        landType: input.land_type,
        built: input.built,
        pool: input.pool,
        crop: input.crops,
        irrigated: input.irrigated,
        ...limitsOf("min", input.minimum),
        ...limitsOf("max", input.maximum),
      };
      try {
        const count = cursor && limit > 0 ? undefined : await client.countParcels(filters);
        const nothingToList = limit === 0 || count?.data.parcels === 0;
        const page = nothingToList ? undefined : await client.searchParcels(filters, { sort, limit, cursor, lang });
        const parcels = page?.data.items ?? [];
        return jsonResult(compact({
          country: page?.data.country ?? count?.data.country,
          total: count && describeCount(count.data),
          parcels: parcels.map(describeParcel),
          parcels_left_out: count && notListed(count.data.parcels, parcels.length),
          next_cursor: page?.data.nextCursor,
          quota_cut: page?.data.quotaCut,
          units_spent: (count ? COUNT_UNITS : 0) + (page?.data.unitsSpent ?? 0),
          data_date: page?.data.dataDate ?? count?.data.dataDate,
          ...credits(page?.data ?? count?.data ?? {}),
        }), page?.quota ?? count?.quota);
      } catch (error) {
        return handleToolError(error);
      }
    },
  );
}
