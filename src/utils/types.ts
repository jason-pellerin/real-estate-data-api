/**
 * Real Estate Data API - Type Definitions
 * Self-healing property data extraction
 */

import { z } from 'zod';

// ============================================================================
// INPUT SCHEMAS
// ============================================================================

export const InputSchema = z.object({
  searchType: z.enum(['location', 'url', 'zpid', 'address']).default('location'),
  location: z.string().optional(),
  urls: z.array(z.string()).optional(),
  zpids: z.array(z.string()).optional(),
  address: z.string().optional(),
  sources: z.array(z.enum(['zillow', 'redfin', 'realtor'])).default(['zillow', 'redfin']),
  listingStatus: z.array(z.enum(['for_sale', 'pending', 'sold', 'for_rent', 'off_market'])).default(['for_sale']),
  propertyTypes: z.array(z.enum(['single_family', 'condo', 'townhouse', 'multi_family', 'land', 'manufactured', 'apartment'])).default(['single_family', 'condo', 'townhouse']),
  priceMin: z.number().optional(),
  priceMax: z.number().optional(),
  bedsMin: z.number().optional(),
  bedsMax: z.number().optional(),
  bathsMin: z.number().optional(),
  sqftMin: z.number().optional(),
  sqftMax: z.number().optional(),
  maxResults: z.number().min(1).max(10000).default(100),
  includeValuations: z.boolean().default(true),
  includePhotos: z.boolean().default(false),
  includeHistory: z.boolean().default(false),
  includeSchools: z.boolean().default(false),
  stealthLevel: z.enum(['standard', 'careful', 'paranoid']).default('careful'),
  selfHealingEnabled: z.boolean().default(true),
  aggregateResults: z.boolean().default(true),
  scraperApiKey: z.string().optional(),
  twoCaptchaKey: z.string().optional(),
  proxyConfiguration: z.any().optional(),
  webhookUrl: z.string().optional(),
});

export type Input = z.infer<typeof InputSchema>;

// ============================================================================
// PROPERTY DATA SCHEMAS
// ============================================================================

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
  range?: { low: number; high: number };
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

// Unified property record from any source
export interface Property {
  // Identity
  id: string;                      // Our unique ID (hash of address)
  zpid?: string;                   // Zillow Property ID
  redfinId?: string;               // Redfin listing ID
  realtorId?: string;              // Realtor.com ID
  mlsId?: string;                  // MLS listing ID
  
  // Location
  address: Address;
  formattedAddress: string;
  
  // Listing Info
  listPrice: number;
  originalPrice?: number;
  pricePerSqft?: number;
  listDate?: string;
  status: 'active' | 'pending' | 'sold' | 'for_rent' | 'off_market';
  daysOnMarket?: number;
  
  // Property Details
  propertyType: string;
  yearBuilt?: number;
  beds: number;
  baths: number;
  sqft?: number;
  lotSize?: number;
  stories?: number;
  parking?: string;
  
  // Features
  features?: string[];
  description?: string;
  
  // Valuations
  zestimate?: Valuation;
  rentZestimate?: Valuation;
  redfinEstimate?: Valuation;
  
  // Additional Data
  photos?: PropertyPhoto[];
  priceHistory?: PriceHistoryEntry[];
  schools?: School[];
  walkScore?: number;
  transitScore?: number;
  bikeScore?: number;
  
  // Agent/Broker
  listingAgent?: {
    name: string;
    phone?: string;
    company?: string;
  };
  
  // Metadata
  sources: string[];               // Which platforms this data came from
  confidence: number;              // 0-1 based on source agreement
  lastUpdated: string;
  extractedAt: string;
}

// ============================================================================
// SELECTOR STRATEGIES (Self-Healing)
// ============================================================================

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

// ============================================================================
// FINGERPRINT PROFILES
// ============================================================================

export interface FingerprintProfile {
  id: string;
  userAgent: string;
  viewport: { width: number; height: number };
  platform: string;
  language: string;
  timezone: string;
  webglVendor: string;
  webglRenderer: string;
  hardwareConcurrency: number;
  deviceMemory: number;
}

// ============================================================================
// EXTRACTION RESULTS
// ============================================================================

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

// ============================================================================
// STEALTH CONFIG
// ============================================================================

export const STEALTH_CONFIGS = {
  standard: {
    minDelay: 500,
    maxDelay: 2000,
    scrollDelay: 100,
    typingDelay: 30,
    requestsPerMinute: 30,
  },
  careful: {
    minDelay: 1000,
    maxDelay: 4000,
    scrollDelay: 200,
    typingDelay: 50,
    requestsPerMinute: 15,
  },
  paranoid: {
    minDelay: 2000,
    maxDelay: 8000,
    scrollDelay: 400,
    typingDelay: 80,
    requestsPerMinute: 6,
  },
} as const;

export type StealthLevel = keyof typeof STEALTH_CONFIGS;
