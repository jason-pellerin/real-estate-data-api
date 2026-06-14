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
};
//# sourceMappingURL=types.js.map