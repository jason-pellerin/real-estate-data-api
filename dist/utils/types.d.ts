/**
 * Real Estate Data API - Type Definitions
 * Self-healing property data extraction
 */
import { z } from 'zod';
export declare const InputSchema: z.ZodObject<{
    searchType: z.ZodDefault<z.ZodEnum<["location", "url", "zpid", "address"]>>;
    location: z.ZodOptional<z.ZodString>;
    urls: z.ZodOptional<z.ZodArray<z.ZodString, "many">>;
    zpids: z.ZodOptional<z.ZodArray<z.ZodString, "many">>;
    address: z.ZodOptional<z.ZodString>;
    sources: z.ZodDefault<z.ZodArray<z.ZodEnum<["zillow", "redfin", "realtor"]>, "many">>;
    listingStatus: z.ZodDefault<z.ZodArray<z.ZodEnum<["for_sale", "pending", "sold", "for_rent", "off_market"]>, "many">>;
    propertyTypes: z.ZodDefault<z.ZodArray<z.ZodEnum<["single_family", "condo", "townhouse", "multi_family", "land", "manufactured", "apartment"]>, "many">>;
    priceMin: z.ZodOptional<z.ZodNumber>;
    priceMax: z.ZodOptional<z.ZodNumber>;
    bedsMin: z.ZodOptional<z.ZodNumber>;
    bedsMax: z.ZodOptional<z.ZodNumber>;
    bathsMin: z.ZodOptional<z.ZodNumber>;
    sqftMin: z.ZodOptional<z.ZodNumber>;
    sqftMax: z.ZodOptional<z.ZodNumber>;
    maxResults: z.ZodDefault<z.ZodNumber>;
    includeValuations: z.ZodDefault<z.ZodBoolean>;
    includePhotos: z.ZodDefault<z.ZodBoolean>;
    includeHistory: z.ZodDefault<z.ZodBoolean>;
    includeSchools: z.ZodDefault<z.ZodBoolean>;
    stealthLevel: z.ZodDefault<z.ZodEnum<["standard", "careful", "paranoid"]>>;
    selfHealingEnabled: z.ZodDefault<z.ZodBoolean>;
    aggregateResults: z.ZodDefault<z.ZodBoolean>;
    scraperApiKey: z.ZodOptional<z.ZodString>;
    twoCaptchaKey: z.ZodOptional<z.ZodString>;
    proxyConfiguration: z.ZodOptional<z.ZodAny>;
    webhookUrl: z.ZodOptional<z.ZodString>;
}, "strip", z.ZodTypeAny, {
    searchType: "location" | "url" | "zpid" | "address";
    sources: ("zillow" | "redfin" | "realtor")[];
    listingStatus: ("for_sale" | "pending" | "sold" | "for_rent" | "off_market")[];
    propertyTypes: ("single_family" | "condo" | "townhouse" | "multi_family" | "land" | "manufactured" | "apartment")[];
    maxResults: number;
    includeValuations: boolean;
    includePhotos: boolean;
    includeHistory: boolean;
    includeSchools: boolean;
    stealthLevel: "standard" | "careful" | "paranoid";
    selfHealingEnabled: boolean;
    aggregateResults: boolean;
    location?: string | undefined;
    address?: string | undefined;
    urls?: string[] | undefined;
    zpids?: string[] | undefined;
    priceMin?: number | undefined;
    priceMax?: number | undefined;
    bedsMin?: number | undefined;
    bedsMax?: number | undefined;
    bathsMin?: number | undefined;
    sqftMin?: number | undefined;
    sqftMax?: number | undefined;
    scraperApiKey?: string | undefined;
    twoCaptchaKey?: string | undefined;
    proxyConfiguration?: any;
    webhookUrl?: string | undefined;
}, {
    location?: string | undefined;
    address?: string | undefined;
    searchType?: "location" | "url" | "zpid" | "address" | undefined;
    urls?: string[] | undefined;
    zpids?: string[] | undefined;
    sources?: ("zillow" | "redfin" | "realtor")[] | undefined;
    listingStatus?: ("for_sale" | "pending" | "sold" | "for_rent" | "off_market")[] | undefined;
    propertyTypes?: ("single_family" | "condo" | "townhouse" | "multi_family" | "land" | "manufactured" | "apartment")[] | undefined;
    priceMin?: number | undefined;
    priceMax?: number | undefined;
    bedsMin?: number | undefined;
    bedsMax?: number | undefined;
    bathsMin?: number | undefined;
    sqftMin?: number | undefined;
    sqftMax?: number | undefined;
    maxResults?: number | undefined;
    includeValuations?: boolean | undefined;
    includePhotos?: boolean | undefined;
    includeHistory?: boolean | undefined;
    includeSchools?: boolean | undefined;
    stealthLevel?: "standard" | "careful" | "paranoid" | undefined;
    selfHealingEnabled?: boolean | undefined;
    aggregateResults?: boolean | undefined;
    scraperApiKey?: string | undefined;
    twoCaptchaKey?: string | undefined;
    proxyConfiguration?: any;
    webhookUrl?: string | undefined;
}>;
export type Input = z.infer<typeof InputSchema>;
export interface Address {
    street: string;
    city: string;
    state: string;
    zip: string;
    county?: string;
    neighborhood?: string;
    coordinates?: {
        lat: number;
        lng: number;
    };
}
export interface Valuation {
    value: number;
    range?: {
        low: number;
        high: number;
    };
    change?: number;
    changePercent?: number;
    date: string;
    source: string;
}
export interface PriceHistoryEntry {
    date: string;
    event: string;
    price: number;
    pricePerSqft?: number;
    source: string;
}
export interface School {
    name: string;
    type: 'elementary' | 'middle' | 'high' | 'private';
    rating?: number;
    distance?: number;
    grades?: string;
}
export interface PropertyPhoto {
    url: string;
    caption?: string;
    order: number;
}
export interface Property {
    id: string;
    zpid?: string;
    redfinId?: string;
    realtorId?: string;
    mlsId?: string;
    address: Address;
    formattedAddress: string;
    listPrice: number;
    originalPrice?: number;
    pricePerSqft?: number;
    listDate?: string;
    status: 'active' | 'pending' | 'sold' | 'for_rent' | 'off_market';
    daysOnMarket?: number;
    propertyType: string;
    yearBuilt?: number;
    beds: number;
    baths: number;
    sqft?: number;
    lotSize?: number;
    stories?: number;
    parking?: string;
    features?: string[];
    description?: string;
    zestimate?: Valuation;
    rentZestimate?: Valuation;
    redfinEstimate?: Valuation;
    photos?: PropertyPhoto[];
    priceHistory?: PriceHistoryEntry[];
    schools?: School[];
    walkScore?: number;
    transitScore?: number;
    bikeScore?: number;
    listingAgent?: {
        name: string;
        phone?: string;
        company?: string;
    };
    sources: string[];
    confidence: number;
    lastUpdated: string;
    extractedAt: string;
}
export interface SelectorStrategy {
    name: string;
    primary: string;
    fallbacks: string[];
    semanticHint: string;
    validator?: (value: any) => boolean;
    transformer?: (value: string) => any;
    lastValidated?: string;
    successCount: number;
    failCount: number;
}
export interface SelectorRegistry {
    [key: string]: SelectorStrategy;
}
export interface FingerprintProfile {
    id: string;
    userAgent: string;
    viewport: {
        width: number;
        height: number;
    };
    platform: string;
    language: string;
    timezone: string;
    webglVendor: string;
    webglRenderer: string;
    hardwareConcurrency: number;
    deviceMemory: number;
}
export interface ExtractionResult {
    success: boolean;
    source: string;
    properties: Property[];
    totalFound: number;
    extracted: number;
    errors: string[];
    healingActions: string[];
    metrics: {
        durationMs: number;
        requestCount: number;
        blockedCount: number;
        healedSelectors: number;
    };
}
export declare const STEALTH_CONFIGS: {
    readonly standard: {
        readonly minDelay: 500;
        readonly maxDelay: 2000;
        readonly scrollDelay: 100;
        readonly typingDelay: 30;
        readonly requestsPerMinute: 30;
    };
    readonly careful: {
        readonly minDelay: 1000;
        readonly maxDelay: 4000;
        readonly scrollDelay: 200;
        readonly typingDelay: 50;
        readonly requestsPerMinute: 15;
    };
    readonly paranoid: {
        readonly minDelay: 2000;
        readonly maxDelay: 8000;
        readonly scrollDelay: 400;
        readonly typingDelay: 80;
        readonly requestsPerMinute: 6;
    };
};
export type StealthLevel = keyof typeof STEALTH_CONFIGS;
//# sourceMappingURL=types.d.ts.map