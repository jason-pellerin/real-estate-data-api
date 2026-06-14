/**
 * Redfin Extractor
 * Self-healing property data extraction from Redfin
 */
import { Actor, log } from 'apify';
import { initRedfinSelectors, persistSelectors, loadPersistedSelectors } from '../utils/healing.js';
import { humanNavigate, humanWait, simulateReading } from '../stealth/behavioral.js';
import { getRandomFingerprint, generateFingerprintScript } from '../stealth/fingerprint.js';
const REDFIN_BASE = 'https://www.redfin.com';
/**
 * Build Redfin search URL from input parameters
 */
function buildSearchUrl(input) {
    if (!input.location)
        return REDFIN_BASE;
    // Parse location - expecting "City, ST" format
    const parts = input.location.split(',').map(p => p.trim());
    const city = parts[0]?.replace(/\s+/g, '-') || '';
    const state = parts[1]?.toUpperCase() || '';
    // Redfin URL format: /state/city or just search
    let url;
    if (state && city) {
        // State abbreviation to full name mapping
        const stateMap = {
            'AL': 'Alabama', 'AK': 'Alaska', 'AZ': 'Arizona', 'AR': 'Arkansas',
            'CA': 'California', 'CO': 'Colorado', 'CT': 'Connecticut', 'DE': 'Delaware',
            'FL': 'Florida', 'GA': 'Georgia', 'HI': 'Hawaii', 'ID': 'Idaho',
            'IL': 'Illinois', 'IN': 'Indiana', 'IA': 'Iowa', 'KS': 'Kansas',
            'KY': 'Kentucky', 'LA': 'Louisiana', 'ME': 'Maine', 'MD': 'Maryland',
            'MA': 'Massachusetts', 'MI': 'Michigan', 'MN': 'Minnesota', 'MS': 'Mississippi',
            'MO': 'Missouri', 'MT': 'Montana', 'NE': 'Nebraska', 'NV': 'Nevada',
            'NH': 'New-Hampshire', 'NJ': 'New-Jersey', 'NM': 'New-Mexico', 'NY': 'New-York',
            'NC': 'North-Carolina', 'ND': 'North-Dakota', 'OH': 'Ohio', 'OK': 'Oklahoma',
            'OR': 'Oregon', 'PA': 'Pennsylvania', 'RI': 'Rhode-Island', 'SC': 'South-Carolina',
            'SD': 'South-Dakota', 'TN': 'Tennessee', 'TX': 'Texas', 'UT': 'Utah',
            'VT': 'Vermont', 'VA': 'Virginia', 'WA': 'Washington', 'WV': 'West-Virginia',
            'WI': 'Wisconsin', 'WY': 'Wyoming', 'DC': 'District-of-Columbia'
        };
        const stateName = stateMap[state] || state;
        url = `${REDFIN_BASE}/${stateName}/${city}`;
    }
    else if (/^\d{5}$/.test(input.location)) {
        // ZIP code search
        url = `${REDFIN_BASE}/zipcode/${input.location}`;
    }
    else {
        // Fallback - use city name
        url = `${REDFIN_BASE}/city/${city}`;
    }
    return url;
}
/**
 * Extract properties from Redfin search results
 */
async function extractSearchResults(page, selectors, maxResults, stealthLevel) {
    const properties = [];
    // Wait for results container
    try {
        await page.waitForSelector(selectors.searchResults.primary, { timeout: 30000 });
    }
    catch {
        // Try fallback
        await page.waitForSelector(selectors.searchResults.fallbacks[0], { timeout: 10000 });
    }
    // Simulate reading
    await simulateReading(page, stealthLevel, 2000);
    // Get property cards
    let cards = await page.$$(selectors.propertyCard.primary);
    if (cards.length === 0) {
        cards = await page.$$(selectors.propertyCard.fallbacks[0]);
    }
    log.info(`Found ${cards.length} Redfin property cards`);
    for (let i = 0; i < Math.min(cards.length, maxResults); i++) {
        const card = cards[i];
        try {
            // Extract within card context
            const priceEl = await card.$(selectors.price.primary) || await card.$(selectors.price.fallbacks[0]);
            const addressEl = await card.$(selectors.address.primary) || await card.$(selectors.address.fallbacks[0]);
            const bedsEl = await card.$(selectors.beds.primary) || await card.$('[class*="beds"]');
            const bathsEl = await card.$(selectors.baths.primary) || await card.$('[class*="bath"]');
            const sqftEl = await card.$(selectors.sqft.primary) || await card.$('[class*="sqft"]');
            // Get text values
            const priceText = priceEl ? await priceEl.textContent() : null;
            const addressText = addressEl ? await addressEl.textContent() : null;
            const bedsText = bedsEl ? await bedsEl.textContent() : null;
            const bathsText = bathsEl ? await bathsEl.textContent() : null;
            const sqftText = sqftEl ? await sqftEl.textContent() : null;
            // Parse values
            const price = priceText ? parseInt(priceText.replace(/[$,]/g, ''), 10) : 0;
            const beds = bedsText ? parseInt(bedsText.match(/\d+/)?.[0] || '0', 10) : 0;
            const baths = bathsText ? parseFloat(bathsText.match(/[\d.]+/)?.[0] || '0') : 0;
            const sqft = sqftText ? parseInt(sqftText.replace(/[,\s]/g, '').match(/\d+/)?.[0] || '0', 10) : undefined;
            // Parse address
            const fullAddress = addressText?.trim() || '';
            const addressParts = fullAddress.split(',').map(p => p.trim());
            // Get listing ID from link
            const link = await card.$('a[href*="/home/"]');
            const href = link ? await link.getAttribute('href') : null;
            const idMatch = href?.match(/\/home\/(\d+)/);
            const redfinId = idMatch ? idMatch[1] : undefined;
            const property = {
                id: redfinId || `redfin-${Date.now()}-${i}`,
                redfinId,
                address: {
                    street: addressParts[0] || '',
                    city: addressParts[1] || '',
                    state: addressParts[2]?.split(' ')[0] || '',
                    zip: addressParts[2]?.split(' ')[1] || '',
                },
                formattedAddress: fullAddress,
                listPrice: price,
                status: 'active',
                propertyType: 'single_family',
                beds,
                baths,
                sqft,
                sources: ['redfin'],
                confidence: 1,
                lastUpdated: new Date().toISOString(),
                extractedAt: new Date().toISOString(),
            };
            properties.push(property);
            // Random delay
            if (i < cards.length - 1 && Math.random() < 0.2) {
                await humanWait(stealthLevel);
            }
        }
        catch (error) {
            log.warning(`Failed to extract Redfin card ${i}: ${error}`);
        }
    }
    return properties;
}
/**
 * Extract detailed property data from Redfin listing page
 */
async function extractPropertyDetails(page, url, selectors, stealthLevel) {
    await humanNavigate(page, url, stealthLevel);
    await simulateReading(page, stealthLevel, 2000);
    const details = {};
    // Try to get Redfin Estimate
    const estimateEl = await page.$(selectors.estimate.primary) ||
        await page.$('[class*="estimate"]') ||
        await page.$('span:has-text("Redfin Estimate")');
    if (estimateEl) {
        const estimateText = await estimateEl.textContent();
        if (estimateText) {
            const match = estimateText.match(/\$[\d,]+/);
            if (match) {
                details.redfinEstimate = {
                    value: parseInt(match[0].replace(/[$,]/g, ''), 10),
                    date: new Date().toISOString(),
                    source: 'redfin',
                };
            }
        }
    }
    // Year built
    const yearEl = await page.$('span:has-text("Year Built") + span') ||
        await page.$('[class*="year-built"]');
    if (yearEl) {
        const yearText = await yearEl.textContent();
        if (yearText) {
            const match = yearText.match(/\d{4}/);
            if (match) {
                details.yearBuilt = parseInt(match[0], 10);
            }
        }
    }
    // Lot size
    const lotEl = await page.$('span:has-text("Lot Size") + span') ||
        await page.$('[class*="lot-size"]');
    if (lotEl) {
        const lotText = await lotEl.textContent();
        if (lotText) {
            const match = lotText.match(/([\d,.]+)/);
            if (match) {
                details.lotSize = parseFloat(match[1].replace(/,/g, ''));
            }
        }
    }
    // Walk score
    const walkScoreEl = await page.$('[class*="WalkScore"]') ||
        await page.$('span:has-text("Walk Score")');
    if (walkScoreEl) {
        const scoreText = await walkScoreEl.textContent();
        if (scoreText) {
            const match = scoreText.match(/(\d+)/);
            if (match) {
                details.walkScore = parseInt(match[1], 10);
            }
        }
    }
    return details;
}
/**
 * Main Redfin extraction function
 */
export async function extractFromRedfin(context, input) {
    const startTime = Date.now();
    const result = {
        success: false,
        source: 'redfin',
        properties: [],
        totalFound: 0,
        extracted: 0,
        errors: [],
        healingActions: [],
        metrics: {
            durationMs: 0,
            requestCount: 0,
            blockedCount: 0,
            healedSelectors: 0,
        },
    };
    // Load or initialize selectors
    let selectors = await loadPersistedSelectors('redfin');
    if (!selectors) {
        selectors = initRedfinSelectors();
    }
    const stealthLevel = input.stealthLevel || 'careful';
    try {
        const page = await context.newPage();
        const fingerprint = getRandomFingerprint();
        await page.addInitScript(generateFingerprintScript(fingerprint));
        await page.setViewportSize(fingerprint.viewport);
        result.metrics.requestCount++;
        if (input.searchType === 'location' && input.location) {
            const searchUrl = buildSearchUrl(input);
            log.info(`Navigating to Redfin search: ${searchUrl}`);
            await humanNavigate(page, searchUrl, stealthLevel);
            // Check for blocking
            const blocked = await page.$('text=Access Denied') ||
                await page.$('text=verify you are human') ||
                await page.$('text=captcha');
            if (blocked) {
                result.errors.push('Blocked by Redfin - residential proxies required. Enable Apify Proxy with RESIDENTIAL group.');
                result.metrics.blockedCount++;
                // Save screenshot for debugging
                const screenshot = await page.screenshot({ fullPage: false });
                const store = await Actor.openKeyValueStore();
                await store.setValue('redfin-blocked-screenshot', screenshot, { contentType: 'image/png' });
                log.warning('Saved blocked page screenshot to key-value store');
                await page.close();
                return result;
            }
            // Save debug screenshot
            const debugScreenshot = await page.screenshot({ fullPage: false });
            const debugStore = await Actor.openKeyValueStore();
            await debugStore.setValue('redfin-page-screenshot', debugScreenshot, { contentType: 'image/png' });
            log.info('Saved Redfin page screenshot for debugging');
            const properties = await extractSearchResults(page, selectors, input.maxResults || 100, stealthLevel);
            result.properties = properties;
            result.totalFound = properties.length;
            result.extracted = properties.length;
            // Get property details if valuations requested
            if (input.includeValuations && properties.length > 0) {
                log.info(`Fetching detailed Redfin data for ${Math.min(10, properties.length)} properties...`);
                for (let i = 0; i < Math.min(10, properties.length); i++) {
                    const prop = properties[i];
                    if (prop.redfinId) {
                        try {
                            await humanWait(stealthLevel);
                            const detailUrl = `${REDFIN_BASE}/home/${prop.redfinId}`;
                            const details = await extractPropertyDetails(page, detailUrl, selectors, stealthLevel);
                            Object.assign(prop, details);
                            result.metrics.requestCount++;
                        }
                        catch (error) {
                            log.warning(`Failed to get Redfin details for ${prop.redfinId}: ${error}`);
                        }
                    }
                }
            }
        }
        else if (input.searchType === 'url' && input.urls) {
            for (const url of input.urls.slice(0, input.maxResults || 100)) {
                if (!url.includes('redfin.com'))
                    continue;
                try {
                    await humanWait(stealthLevel);
                    const idMatch = url.match(/\/home\/(\d+)/);
                    const redfinId = idMatch ? idMatch[1] : undefined;
                    const details = await extractPropertyDetails(page, url, selectors, stealthLevel);
                    const property = {
                        id: redfinId || `redfin-${Date.now()}`,
                        redfinId,
                        address: { street: '', city: '', state: '', zip: '' },
                        formattedAddress: '',
                        listPrice: 0,
                        status: 'active',
                        propertyType: 'single_family',
                        beds: 0,
                        baths: 0,
                        sources: ['redfin'],
                        confidence: 1,
                        lastUpdated: new Date().toISOString(),
                        extractedAt: new Date().toISOString(),
                        ...details,
                    };
                    result.properties.push(property);
                    result.metrics.requestCount++;
                }
                catch (error) {
                    result.errors.push(`Failed to extract Redfin URL ${url}: ${error}`);
                }
            }
            result.totalFound = result.properties.length;
            result.extracted = result.properties.length;
        }
        await page.close();
        result.success = result.properties.length > 0;
        await persistSelectors('redfin', selectors);
    }
    catch (error) {
        result.errors.push(`Redfin extraction failed: ${error}`);
    }
    result.metrics.durationMs = Date.now() - startTime;
    return result;
}
//# sourceMappingURL=redfin.js.map