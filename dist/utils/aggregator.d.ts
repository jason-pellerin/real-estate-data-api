/**
 * Multi-Source Data Aggregator
 * Merges property data from Zillow, Redfin, and other sources
 */
import type { Property } from './types.js';
/**
 * Aggregate properties from multiple sources
 */
export declare function aggregateProperties(properties: Property[]): Property[];
/**
 * Deduplicate properties from same source
 */
export declare function deduplicateProperties(properties: Property[]): Property[];
//# sourceMappingURL=aggregator.d.ts.map