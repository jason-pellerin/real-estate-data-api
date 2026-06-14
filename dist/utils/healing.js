/**
 * Self-Healing Selector System
 * Automatically repairs broken selectors when sites change
 */
import { Actor, log } from 'apify';
// In-memory selector registry
const selectorRegistry = {};
/**
 * Initialize selector strategies for Zillow
 */
export function initZillowSelectors() {
    return {
        // Search results
        searchResults: {
            name: 'searchResults',
            primary: '[data-testid="search-result-list-container"]',
            fallbacks: [
                '#search-page-list-container',
                '.search-results',
                '[class*="SearchResultList"]',
                'ul[class*="photo-cards"]',
            ],
            semanticHint: 'container holding property search result cards',
            successCount: 0,
            failCount: 0,
        },
        propertyCard: {
            name: 'propertyCard',
            primary: '[data-testid="property-card"]',
            fallbacks: [
                'article[data-test="property-card"]',
                '.list-card',
                '[class*="PropertyCard"]',
                '.property-card',
            ],
            semanticHint: 'individual property listing card in search results',
            successCount: 0,
            failCount: 0,
        },
        price: {
            name: 'price',
            primary: '[data-testid="property-card-price"]',
            fallbacks: [
                '[data-test="property-card-price"]',
                '.list-card-price',
                'span[class*="price"]',
                '[class*="Price"]:not([class*="change"])',
            ],
            semanticHint: 'property listing price in USD format like $500,000',
            validator: (v) => /^\$[\d,]+/.test(v),
            transformer: (v) => parseInt(v.replace(/[$,]/g, ''), 10),
            successCount: 0,
            failCount: 0,
        },
        address: {
            name: 'address',
            primary: '[data-testid="property-card-addr"]',
            fallbacks: [
                '[data-test="property-card-addr"]',
                'address',
                '.list-card-addr',
                '[class*="address"]',
            ],
            semanticHint: 'property street address',
            successCount: 0,
            failCount: 0,
        },
        beds: {
            name: 'beds',
            primary: '[data-testid="property-card-beds"]',
            fallbacks: [
                'li:has-text("bd")',
                '[class*="beds"]',
                'abbr[title*="bed"]',
            ],
            semanticHint: 'number of bedrooms like "3 bd" or "3 beds"',
            validator: (v) => /\d+/.test(v),
            transformer: (v) => parseInt(v.match(/\d+/)?.[0] || '0', 10),
            successCount: 0,
            failCount: 0,
        },
        baths: {
            name: 'baths',
            primary: '[data-testid="property-card-baths"]',
            fallbacks: [
                'li:has-text("ba")',
                '[class*="bath"]',
                'abbr[title*="bath"]',
            ],
            semanticHint: 'number of bathrooms like "2 ba" or "2.5 baths"',
            validator: (v) => /[\d.]+/.test(v),
            transformer: (v) => parseFloat(v.match(/[\d.]+/)?.[0] || '0'),
            successCount: 0,
            failCount: 0,
        },
        sqft: {
            name: 'sqft',
            primary: '[data-testid="property-card-sqft"]',
            fallbacks: [
                'li:has-text("sqft")',
                '[class*="sqft"]',
                'abbr[title*="square"]',
            ],
            semanticHint: 'square footage like "1,500 sqft"',
            validator: (v) => /[\d,]+/.test(v),
            transformer: (v) => parseInt(v.replace(/[,\s]/g, '').match(/\d+/)?.[0] || '0', 10),
            successCount: 0,
            failCount: 0,
        },
        zestimate: {
            name: 'zestimate',
            primary: '[data-testid="zestimate-value"]',
            fallbacks: [
                '[class*="zestimate"]',
                'span:has-text("Zestimate")',
                '[data-test*="zestimate"]',
            ],
            semanticHint: 'Zillow Zestimate value in USD',
            validator: (v) => /\$[\d,]+/.test(v),
            transformer: (v) => parseInt(v.replace(/[$,]/g, ''), 10),
            successCount: 0,
            failCount: 0,
        },
        zpid: {
            name: 'zpid',
            primary: 'a[href*="/homedetails/"]',
            fallbacks: [
                '[data-zpid]',
                'a[href*="zpid"]',
            ],
            semanticHint: 'link or attribute containing Zillow Property ID',
            transformer: (v) => {
                const match = v.match(/(\d{7,})/);
                return match ? match[1] : null;
            },
            successCount: 0,
            failCount: 0,
        },
    };
}
/**
 * Initialize selector strategies for Redfin
 */
export function initRedfinSelectors() {
    return {
        searchResults: {
            name: 'searchResults',
            primary: '[data-rf-test-id="homes-list"]',
            fallbacks: [
                '.HomeViews',
                '[class*="searchResults"]',
                '.search-results-container',
            ],
            semanticHint: 'container holding property search results',
            successCount: 0,
            failCount: 0,
        },
        propertyCard: {
            name: 'propertyCard',
            primary: '[data-rf-test-id="home-card"]',
            fallbacks: [
                '.HomeCard',
                '[class*="homeCard"]',
                '.listing-card',
            ],
            semanticHint: 'individual property card in results',
            successCount: 0,
            failCount: 0,
        },
        price: {
            name: 'price',
            primary: '[data-rf-test-id="home-card-price"]',
            fallbacks: [
                '.HomeCardPrice',
                '[class*="price"]',
                'span.bp-Homecard__Price',
            ],
            semanticHint: 'property price in USD',
            validator: (v) => /^\$[\d,]+/.test(v),
            transformer: (v) => parseInt(v.replace(/[$,]/g, ''), 10),
            successCount: 0,
            failCount: 0,
        },
        address: {
            name: 'address',
            primary: '[data-rf-test-id="home-card-address"]',
            fallbacks: [
                '.homeAddress',
                '[class*="address"]',
                '.bp-Homecard__Address',
            ],
            semanticHint: 'property street address',
            successCount: 0,
            failCount: 0,
        },
        beds: {
            name: 'beds',
            primary: '[data-rf-test-id="home-card-beds"]',
            fallbacks: [
                '.HomeStatsV2 span:has-text("Beds")',
                '[class*="beds"]',
            ],
            semanticHint: 'number of bedrooms',
            validator: (v) => /\d+/.test(v),
            transformer: (v) => parseInt(v.match(/\d+/)?.[0] || '0', 10),
            successCount: 0,
            failCount: 0,
        },
        baths: {
            name: 'baths',
            primary: '[data-rf-test-id="home-card-baths"]',
            fallbacks: [
                '.HomeStatsV2 span:has-text("Baths")',
                '[class*="bath"]',
            ],
            semanticHint: 'number of bathrooms',
            validator: (v) => /[\d.]+/.test(v),
            transformer: (v) => parseFloat(v.match(/[\d.]+/)?.[0] || '0'),
            successCount: 0,
            failCount: 0,
        },
        sqft: {
            name: 'sqft',
            primary: '[data-rf-test-id="home-card-sqft"]',
            fallbacks: [
                '.HomeStatsV2 span:has-text("Sq Ft")',
                '[class*="sqft"]',
            ],
            semanticHint: 'square footage',
            validator: (v) => /[\d,]+/.test(v),
            transformer: (v) => parseInt(v.replace(/[,\s]/g, '').match(/\d+/)?.[0] || '0', 10),
            successCount: 0,
            failCount: 0,
        },
        estimate: {
            name: 'estimate',
            primary: '[data-rf-test-id="redfin-estimate"]',
            fallbacks: [
                '[class*="estimate"]',
                'span:has-text("Redfin Estimate")',
            ],
            semanticHint: 'Redfin property value estimate',
            validator: (v) => /\$[\d,]+/.test(v),
            transformer: (v) => parseInt(v.replace(/[$,]/g, ''), 10),
            successCount: 0,
            failCount: 0,
        },
    };
}
/**
 * Extract value using selector with self-healing fallbacks
 */
export async function extractWithHealing(page, strategy, context) {
    // Try primary selector first
    let element = await page.$(strategy.primary);
    let usedSelector = strategy.primary;
    let healed = false;
    if (element) {
        const text = await element.textContent();
        if (text && (!strategy.validator || strategy.validator(text))) {
            strategy.successCount++;
            const value = strategy.transformer ? strategy.transformer(text) : text.trim();
            return { value, healed: false, selector: usedSelector };
        }
    }
    // Try fallbacks
    for (const fallback of strategy.fallbacks) {
        try {
            element = await page.$(fallback);
            if (element) {
                const text = await element.textContent();
                if (text && (!strategy.validator || strategy.validator(text))) {
                    // Promote this fallback to primary
                    const oldPrimary = strategy.primary;
                    strategy.primary = fallback;
                    strategy.fallbacks = [oldPrimary, ...strategy.fallbacks.filter(f => f !== fallback)];
                    strategy.successCount++;
                    const value = strategy.transformer ? strategy.transformer(text) : text.trim();
                    log.info(`[HEALED] Selector "${strategy.name}" repaired: ${fallback}`);
                    return { value, healed: true, selector: fallback };
                }
            }
        }
        catch {
            // Continue to next fallback
        }
    }
    // All selectors failed
    strategy.failCount++;
    log.warning(`[HEAL-FAIL] All selectors failed for "${strategy.name}"${context ? ` in ${context}` : ''}`);
    return { value: null, healed: false, selector: '' };
}
/**
 * Attempt to discover new selector using semantic hints
 */
export async function discoverSelector(page, semanticHint) {
    // Common patterns to try based on semantic hints
    const patterns = {
        'price': ['[class*="price"]', '[data-*="price"]', 'span:has-text("$")'],
        'address': ['address', '[class*="address"]', '[class*="addr"]'],
        'beds': ['[class*="bed"]', 'abbr[title*="bed"]', 'li:has-text("bd")'],
        'baths': ['[class*="bath"]', 'abbr[title*="bath"]', 'li:has-text("ba")'],
        'sqft': ['[class*="sqft"]', '[class*="sqFt"]', 'abbr[title*="square"]'],
    };
    // Find patterns matching hint keywords
    for (const [keyword, selectors] of Object.entries(patterns)) {
        if (semanticHint.toLowerCase().includes(keyword)) {
            for (const selector of selectors) {
                try {
                    const element = await page.$(selector);
                    if (element) {
                        const text = await element.textContent();
                        if (text && text.trim().length > 0) {
                            return selector;
                        }
                    }
                }
                catch {
                    // Continue
                }
            }
        }
    }
    return null;
}
/**
 * Save selector registry to key-value store for persistence
 */
export async function persistSelectors(source, registry) {
    const store = await Actor.openKeyValueStore();
    await store.setValue(`selectors-${source}`, registry);
}
/**
 * Load selector registry from key-value store
 */
export async function loadPersistedSelectors(source) {
    const store = await Actor.openKeyValueStore();
    return await store.getValue(`selectors-${source}`);
}
/**
 * Get healing statistics
 */
export function getHealingStats(registry) {
    const entries = Object.values(registry);
    const total = entries.length;
    const healthy = entries.filter(s => s.failCount === 0).length;
    const failing = entries.filter(s => s.failCount > s.successCount).length;
    const totalAttempts = entries.reduce((sum, s) => sum + s.successCount + s.failCount, 0);
    const totalSuccesses = entries.reduce((sum, s) => sum + s.successCount, 0);
    const successRate = totalAttempts > 0 ? totalSuccesses / totalAttempts : 1;
    return { total, healthy, failing, successRate };
}
//# sourceMappingURL=healing.js.map