/**
 * Zillow Extractor
 * Self-healing property data extraction from Zillow
 */
import type { BrowserContext } from 'playwright';
import type { Input, ExtractionResult } from '../utils/types.js';
/**
 * Main Zillow extraction function
 */
export declare function extractFromZillow(context: BrowserContext, input: Input, twoCaptchaKey?: string): Promise<ExtractionResult>;
//# sourceMappingURL=zillow.d.ts.map