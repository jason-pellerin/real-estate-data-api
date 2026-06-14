/**
 * Redfin Extractor
 * Self-healing property data extraction from Redfin
 */
import type { BrowserContext } from 'playwright';
import type { Input, ExtractionResult } from '../utils/types.js';
/**
 * Main Redfin extraction function
 */
export declare function extractFromRedfin(context: BrowserContext, input: Input): Promise<ExtractionResult>;
//# sourceMappingURL=redfin.d.ts.map