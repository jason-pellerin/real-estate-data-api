/**
 * Self-Healing Selector System
 * Automatically repairs broken selectors when sites change
 */
import type { Page } from 'playwright';
import type { SelectorStrategy, SelectorRegistry } from './types.js';
/**
 * Initialize selector strategies for Zillow
 */
export declare function initZillowSelectors(): SelectorRegistry;
/**
 * Initialize selector strategies for Redfin
 */
export declare function initRedfinSelectors(): SelectorRegistry;
/**
 * Extract value using selector with self-healing fallbacks
 */
export declare function extractWithHealing(page: Page, strategy: SelectorStrategy, context?: string): Promise<{
    value: any;
    healed: boolean;
    selector: string;
}>;
/**
 * Attempt to discover new selector using semantic hints
 */
export declare function discoverSelector(page: Page, semanticHint: string): Promise<string | null>;
/**
 * Save selector registry to key-value store for persistence
 */
export declare function persistSelectors(source: string, registry: SelectorRegistry): Promise<void>;
/**
 * Load selector registry from key-value store
 */
export declare function loadPersistedSelectors(source: string): Promise<SelectorRegistry | null>;
/**
 * Get healing statistics
 */
export declare function getHealingStats(registry: SelectorRegistry): {
    total: number;
    healthy: number;
    failing: number;
    successRate: number;
};
//# sourceMappingURL=healing.d.ts.map