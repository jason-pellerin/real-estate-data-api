/**
 * Zillow Extractor
 * Self-healing property data extraction from Zillow
 */
import { Actor, log } from 'apify';
import * as cheerio from 'cheerio';
import { initZillowSelectors, extractWithHealing, persistSelectors, loadPersistedSelectors } from '../utils/healing.js';
import { humanWait, simulateReading } from '../stealth/behavioral.js';
import { getRandomFingerprint, generateFingerprintScript } from '../stealth/fingerprint.js';
const ZILLOW_BASE = 'https://www.zillow.com';
/**
 * Solve CAPTCHA using 2Captcha service
 */
async function solve2Captcha(apiKey, pageUrl, siteKey) {
    try {
        log.info('Submitting CAPTCHA to 2Captcha...');
        // Create task
        const createResponse = await fetch('https://api.2captcha.com/createTask', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                clientKey: apiKey,
                task: {
                    type: 'RecaptchaV2TaskProxyless',
                    websiteURL: pageUrl,
                    websiteKey: siteKey || '6Lf-bS0UAAAAAKhLhJpmMomOSFkmSgENjyBgxhh0', // Common Zillow key
                },
            }),
        });
        const createResult = await createResponse.json();
        if (!createResult.taskId) {
            log.warning('2Captcha task creation failed:', createResult);
            return null;
        }
        log.info(`2Captcha task created: ${createResult.taskId}`);
        // Poll for result (max 120 seconds)
        for (let i = 0; i < 24; i++) {
            await new Promise(r => setTimeout(r, 5000));
            const resultResponse = await fetch('https://api.2captcha.com/getTaskResult', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    clientKey: apiKey,
                    taskId: createResult.taskId,
                }),
            });
            const result = await resultResponse.json();
            if (result.status === 'ready' && result.solution?.gRecaptchaResponse) {
                log.info('2Captcha solved successfully!');
                return result.solution.gRecaptchaResponse;
            }
            if (result.errorId && result.errorId > 0) {
                log.warning('2Captcha error:', result);
                return null;
            }
            log.info(`Waiting for 2Captcha... (attempt ${i + 1}/24)`);
        }
        log.warning('2Captcha timeout');
        return null;
    }
    catch (error) {
        log.error(`2Captcha error: ${error}`);
        return null;
    }
}
/**
 * Build Zillow search URL from input parameters
 */
function buildSearchUrl(input) {
    const params = new URLSearchParams();
    // Base search
    let searchPath = '/homes/';
    if (input.location) {
        // Format location for URL (e.g., "Denver, CO" -> "Denver,-CO")
        const formattedLocation = input.location
            .replace(/,\s*/g, '-')
            .replace(/\s+/g, '-');
        searchPath = `/${formattedLocation}/`;
    }
    // Status filters
    const statusMap = {
        for_sale: 'isForSaleByAgent,isForSaleByOwner,isNewConstruction',
        pending: 'isComingSoon,isUnderContract',
        sold: 'isRecentlySold',
        for_rent: 'isForRent',
    };
    // Property type filters
    const typeMap = {
        single_family: 'isAllHomes',
        condo: 'isCondo',
        townhouse: 'isTownhouse',
        multi_family: 'isMultiFamily',
        land: 'isLotLand',
        manufactured: 'isManufactured',
        apartment: 'isApartment',
    };
    // Build filter object for Zillow's URL structure
    const filters = [];
    if (input.priceMin)
        filters.push(`price-${input.priceMin}-`);
    if (input.priceMax)
        filters.push(`-${input.priceMax}`);
    if (input.bedsMin)
        filters.push(`${input.bedsMin}-beds`);
    if (input.sqftMin)
        filters.push(`${input.sqftMin}-sqft`);
    const url = `${ZILLOW_BASE}${searchPath}`;
    return url;
}
/**
 * LIGHTNING FAST extraction using Cheerio (no browser needed!)
 * Parses HTML directly - handles 1.2MB in <100ms instead of 45+ seconds
 */
function extractWithCheerio(html, maxResults) {
    const properties = [];
    const $ = cheerio.load(html);
    // Try to extract from JSON data first (fastest, most reliable)
    // Zillow embeds property data in script tags
    const scripts = $('script').toArray();
    for (const script of scripts) {
        const content = $(script).html() || '';
        // Look for __NEXT_DATA__ or similar JSON structures
        if (content.includes('listResults') || content.includes('searchResults') || content.includes('mapResults')) {
            try {
                // Extract JSON from script content
                const jsonMatch = content.match(/\{[\s\S]*"listResults"[\s\S]*\}/);
                if (jsonMatch) {
                    const data = JSON.parse(jsonMatch[0]);
                    const results = data.cat1?.searchResults?.listResults ||
                        data.searchResults?.listResults ||
                        data.listResults || [];
                    for (const item of results.slice(0, maxResults - properties.length)) {
                        if (properties.length >= maxResults)
                            break;
                        const prop = {
                            id: item.zpid || item.id || `zillow-${Date.now()}-${properties.length}`,
                            zpid: item.zpid?.toString(),
                            address: {
                                street: item.addressStreet || item.address || '',
                                city: item.addressCity || '',
                                state: item.addressState || '',
                                zip: item.addressZipcode || '',
                            },
                            formattedAddress: item.address || `${item.addressStreet}, ${item.addressCity}, ${item.addressState} ${item.addressZipcode}`,
                            listPrice: item.price || item.unformattedPrice || 0,
                            status: 'active',
                            propertyType: item.homeType?.toLowerCase()?.replace(' ', '_') || 'single_family',
                            beds: item.beds || 0,
                            baths: item.baths || 0,
                            sqft: item.area || item.livingArea,
                            lotSize: item.lotAreaValue,
                            sources: ['zillow'],
                            confidence: 1,
                            lastUpdated: new Date().toISOString(),
                            extractedAt: new Date().toISOString(),
                        };
                        if (prop.listPrice > 0) {
                            properties.push(prop);
                        }
                    }
                    if (properties.length > 0) {
                        log.info(`Cheerio JSON extraction: found ${properties.length} properties`);
                        return properties;
                    }
                }
            }
            catch (e) {
                // JSON parse failed, continue to DOM extraction
            }
        }
    }
    // Fallback: Extract from DOM elements using Cheerio selectors
    log.info('Cheerio: falling back to DOM extraction');
    const cardSelectors = [
        '[data-test="property-card"]',
        'article[data-test="property-card"]',
        '[class*="StyledPropertyCardData"]',
        '[class*="property-card"]',
        '.property-card',
        'article[class*="property"]',
        '[class*="HomeCard"]',
    ];
    let cards = null;
    for (const selector of cardSelectors) {
        const found = $(selector);
        if (found.length > 0) {
            cards = found;
            log.info(`Cheerio DOM: found ${found.length} cards with "${selector}"`);
            break;
        }
    }
    if (!cards || cards.length === 0) {
        log.warning('Cheerio: no property cards found in HTML');
        return properties;
    }
    cards.each((i, el) => {
        if (properties.length >= maxResults)
            return false;
        try {
            const card = $(el);
            const cardText = card.text();
            // Extract ZPID from link
            const href = card.find('a[href*="/homedetails/"]').attr('href') || '';
            const zpidMatch = href.match(/(\d{7,})/);
            const zpid = zpidMatch ? zpidMatch[1] : undefined;
            // Extract price
            let price = 0;
            const priceText = card.find('[data-test="property-card-price"], span[class*="price"]').first().text();
            const priceMatch = priceText.match(/\$[\d,]+/);
            if (priceMatch) {
                price = parseInt(priceMatch[0].replace(/[$,]/g, ''), 10);
            }
            // Extract address
            const fullAddress = card.find('address, [data-test="property-card-addr"], [class*="address"]').first().text().trim();
            // Extract beds/baths/sqft (remove times like "11am")
            const cleanText = cardText.replace(/\d{1,2}:\d{2}|\d{1,2}(?:am|pm)/gi, '');
            let beds = 0, baths = 0, sqft;
            const bedsMatch = cleanText.match(/(\d+)\s*(?:bds?|beds?)/i);
            if (bedsMatch)
                beds = parseInt(bedsMatch[1], 10);
            const bathsMatch = cleanText.match(/([\d.]+)\s*(?:ba|baths?)/i);
            if (bathsMatch)
                baths = parseFloat(bathsMatch[1]);
            const sqftMatch = cleanText.match(/([\d,]+)\s*(?:sqft|sq\s*ft)/i);
            if (sqftMatch)
                sqft = parseInt(sqftMatch[1].replace(/,/g, ''), 10);
            const addressParts = fullAddress.split(',').map((p) => p.trim());
            if (price > 0 || fullAddress) {
                properties.push({
                    id: zpid || `zillow-${Date.now()}-${i}`,
                    zpid,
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
                    sources: ['zillow'],
                    confidence: 1,
                    lastUpdated: new Date().toISOString(),
                    extractedAt: new Date().toISOString(),
                });
            }
        }
        catch (error) {
            log.warning(`Cheerio card ${i} error: ${error}`);
        }
    });
    return properties;
}
/**
 * Extract properties from search results page with scrolling and pagination
 */
async function extractSearchResults(page, selectors, maxResults, stealthLevel) {
    const properties = [];
    // Multiple possible selectors for Zillow search results (they change often)
    const resultSelectors = [
        '[data-test="property-card"]',
        'article[data-test="property-card"]',
        '[class*="StyledPropertyCardData"]',
        '[class*="property-card"]',
        '.property-card',
        '[class*="ListItem"]',
        'article[class*="property"]',
        '[class*="HomeCard"]',
        'li[class*="ListItem"]',
        '[id^="zpid_"]',
    ];
    // Find working selector
    let workingSelector = '';
    for (const selector of resultSelectors) {
        try {
            const count = await page.locator(selector).count();
            if (count > 0) {
                log.info(`Found ${count} elements with selector: ${selector}`);
                workingSelector = selector;
                break;
            }
        }
        catch { }
    }
    if (!workingSelector) {
        log.warning('No property cards found with any known selector');
        // Log all IDs and classes on page for debugging
        const elements = await page.evaluate(() => {
            const items = [];
            document.querySelectorAll('*').forEach(el => {
                if (el.id)
                    items.push(`#${el.id}`);
                if (el.className && typeof el.className === 'string') {
                    items.push(...el.className.split(' ').filter(c => c).map(c => `.${c}`));
                }
            });
            return [...new Set(items)].slice(0, 100);
        });
        log.info(`Page elements sample: ${elements.join(', ')}`);
        return properties;
    }
    // Wait briefly for any lazy loading
    await page.waitForTimeout(2000);
    // Simulate reading behavior
    await simulateReading(page, stealthLevel, 3000);
    // SCROLL TO LOAD MORE PROPERTIES (Zillow uses infinite scroll / lazy loading)
    log.info(`Need ${maxResults} results, scrolling to load more properties...`);
    let previousCardCount = 0;
    let scrollAttempts = 0;
    // Zillow shows ~9 cards initially, scrolling may not load more on search pages
    const maxScrollAttempts = Math.min(Math.ceil(maxResults / 5) + 3, 15); // Cap at 15 scrolls
    while (scrollAttempts < maxScrollAttempts) {
        const currentCount = await page.locator(workingSelector).count();
        log.info(`Scroll ${scrollAttempts + 1}: ${currentCount} cards loaded (need ${maxResults})`);
        // Stop if we have enough or no new cards loaded
        if (currentCount >= maxResults) {
            log.info(`Loaded ${currentCount} cards - sufficient for ${maxResults} requested`);
            break;
        }
        if (currentCount === previousCardCount && scrollAttempts > 2) {
            log.info(`No new cards after scroll (${currentCount} total) - may have reached end of results`);
            break;
        }
        previousCardCount = currentCount;
        // Scroll down to trigger lazy loading
        await page.evaluate(() => {
            window.scrollBy(0, window.innerHeight * 0.8);
        });
        // Wait for new content to load (random delay for stealth)
        const waitTime = 1500 + Math.random() * 1000;
        await page.waitForTimeout(waitTime);
        // Small human-like pause
        if (Math.random() < 0.3) {
            await humanWait(stealthLevel);
        }
        scrollAttempts++;
    }
    // Get all property cards after scrolling
    let cards = await page.$$(workingSelector);
    log.info(`After scrolling: ${cards.length} property cards available`);
    // Track extracted ZPIDs to avoid duplicates across pages
    const extractedZpids = new Set();
    let pageNumber = 1;
    // Zillow now shows ~9-10 results per page (used to be 40)
    const maxPages = Math.ceil(maxResults / 8) + 2; // Conservative: assume 8 per page + buffer
    // PAGINATION LOOP - keep extracting until we have enough results
    while (properties.length < maxResults && pageNumber <= maxPages) {
        log.info(`Extracting page ${pageNumber} - have ${properties.length}/${maxResults} properties`);
        for (let i = 0; i < Math.min(cards.length, maxResults - properties.length); i++) {
            const card = cards[i];
            try {
                // Extract data WITHIN each card (not the whole page!)
                const cardText = await card.textContent() || '';
                const cardHtml = await card.innerHTML() || '';
                // Extract ZPID from link first
                const link = await card.$('a[href*="/homedetails/"]');
                const href = link ? await link.getAttribute('href') : null;
                const zpidMatch = href?.match(/(\d{7,})/);
                const zpid = zpidMatch ? zpidMatch[1] : undefined;
                // Extract price - look for $ followed by numbers
                let price = 0;
                const priceEl = await card.$('[data-test="property-card-price"], [data-testid="property-card-price"], span[class*="price"]');
                if (priceEl) {
                    const priceText = await priceEl.textContent() || '';
                    const priceMatch = priceText.match(/\$[\d,]+/);
                    if (priceMatch) {
                        price = parseInt(priceMatch[0].replace(/[$,]/g, ''), 10);
                    }
                }
                // Extract address
                let fullAddress = '';
                const addrEl = await card.$('address, [data-test="property-card-addr"], [data-testid="property-card-addr"], [class*="address"]');
                if (addrEl) {
                    fullAddress = (await addrEl.textContent() || '').trim();
                }
                // Extract beds/baths/sqft from the stats text
                // Zillow format: "3 bds | 2 ba | 1,728 sqft" or "3 bds2 ba1,728 sqft"
                let beds = 0;
                let baths = 0;
                let sqft;
                // Method 1: Look for structured list items
                const listItems = await card.$$('li, span');
                for (const item of listItems) {
                    const text = (await item.textContent() || '').toLowerCase().trim();
                    // Skip time-related text (e.g., "11am")
                    if (text.includes('am') || text.includes('pm') || text.includes(':')) {
                        continue;
                    }
                    // Match beds: "3 bds", "3 bd", "3 beds"
                    const bedsMatch = text.match(/^(\d+)\s*(?:bds?|beds?)$/i);
                    if (bedsMatch && beds === 0) {
                        beds = parseInt(bedsMatch[1], 10);
                        continue;
                    }
                    // Match baths: "2 ba", "2.5 ba", "2 baths"
                    const bathsMatch = text.match(/^([\d.]+)\s*(?:ba|baths?)$/i);
                    if (bathsMatch && baths === 0) {
                        baths = parseFloat(bathsMatch[1]);
                        continue;
                    }
                    // Match sqft: "1,728 sqft", "1728 sq ft"
                    const sqftMatch = text.match(/^([\d,]+)\s*(?:sqft|sq\s*ft)$/i);
                    if (sqftMatch && !sqft) {
                        sqft = parseInt(sqftMatch[1].replace(/,/g, ''), 10);
                        continue;
                    }
                }
                // Method 2: Fallback - parse from full card text
                if (beds === 0 && baths === 0) {
                    // Look for pattern: "3 bds | 2 ba | 1,728 sqft" or similar
                    const statsMatch = cardText.match(/(\d+)\s*(?:bds?|beds?)[|\s]+(\d+(?:\.\d+)?)\s*(?:ba|baths?)[|\s]+([\d,]+)\s*(?:sqft|sq\s*ft)/i);
                    if (statsMatch) {
                        beds = parseInt(statsMatch[1], 10);
                        baths = parseFloat(statsMatch[2]);
                        sqft = parseInt(statsMatch[3].replace(/,/g, ''), 10);
                    }
                    else {
                        // Try individual patterns in card text (excluding times)
                        const cleanText = cardText.replace(/\d{1,2}:\d{2}|\d{1,2}(?:am|pm)/gi, ''); // Remove times
                        const bedsOnly = cleanText.match(/(\d+)\s*(?:bds?|beds?)/i);
                        if (bedsOnly)
                            beds = parseInt(bedsOnly[1], 10);
                        const bathsOnly = cleanText.match(/([\d.]+)\s*(?:ba|baths?)/i);
                        if (bathsOnly)
                            baths = parseFloat(bathsOnly[1]);
                        const sqftOnly = cleanText.match(/([\d,]+)\s*(?:sqft|sq\s*ft)/i);
                        if (sqftOnly)
                            sqft = parseInt(sqftOnly[1].replace(/,/g, ''), 10);
                    }
                }
                // Parse address components
                const addressParts = fullAddress.split(',').map((p) => p.trim());
                const property = {
                    id: zpid || `zillow-${Date.now()}-${i}`,
                    zpid,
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
                    sources: ['zillow'],
                    confidence: 1,
                    lastUpdated: new Date().toISOString(),
                    extractedAt: new Date().toISOString(),
                };
                // Log extraction for debugging
                if (i < 3) {
                    log.info(`Card ${i}: ${fullAddress} | $${price.toLocaleString()} | ${beds}bd/${baths}ba | ${sqft || 'N/A'} sqft`);
                }
                // Skip if we already extracted this property (from a previous page)
                if (zpid && extractedZpids.has(zpid)) {
                    continue;
                }
                if (zpid) {
                    extractedZpids.add(zpid);
                }
                properties.push(property);
                // Random delay between cards
                if (i < cards.length - 1 && Math.random() < 0.3) {
                    await humanWait(stealthLevel);
                }
            }
            catch (error) {
                log.warning(`Failed to extract card ${i}: ${error}`);
            }
        }
        // Check if we need more results and there's a next page
        if (properties.length < maxResults) {
            // Look for pagination / "Next" button
            const nextPageSelectors = [
                'a[rel="next"]',
                'a[title="Next page"]',
                '[aria-label="Next page"]',
                'button:has-text("Next")',
                '.PaginationButton-c11n-8-84-3__sc-si06qm-0:last-child',
                '[data-testid="pagination-next-page"]',
                'a[href*="currentPage"]:has-text(">")',
                '.search-pagination a:last-child',
            ];
            let nextButton = null;
            for (const selector of nextPageSelectors) {
                try {
                    const btn = page.locator(selector).first();
                    if (await btn.count() > 0 && await btn.isVisible()) {
                        nextButton = btn;
                        log.info(`Found next page button with selector: ${selector}`);
                        break;
                    }
                }
                catch { }
            }
            if (nextButton) {
                try {
                    log.info(`Navigating to page ${pageNumber + 1}...`);
                    await nextButton.click();
                    await page.waitForTimeout(3000 + Math.random() * 2000);
                    // Wait for new cards to load
                    await page.waitForSelector(workingSelector, { timeout: 10000 }).catch(() => { });
                    // Get new cards
                    cards = await page.$$(workingSelector);
                    pageNumber++;
                    // Scroll on new page too
                    for (let s = 0; s < 3; s++) {
                        await page.evaluate(() => window.scrollBy(0, window.innerHeight * 0.7));
                        await page.waitForTimeout(1000);
                    }
                    cards = await page.$$(workingSelector);
                    log.info(`Page ${pageNumber}: found ${cards.length} cards`);
                    continue; // Continue the while loop
                }
                catch (navError) {
                    log.warning(`Failed to navigate to next page: ${navError}`);
                    break;
                }
            }
            else {
                log.info('No next page button found - reached end of results');
                break;
            }
        }
        else {
            break; // We have enough results
        }
    } // End pagination while loop
    log.info(`Extraction complete: ${properties.length} properties from ${pageNumber} page(s)`);
    return properties;
}
/**
 * Extract detailed property data from individual listing page (FAST VERSION)
 * Uses ScraperAPI direct fetch for speed when available
 */
async function extractPropertyDetails(context, zpid, selectors, stealthLevel, scraperApiKey) {
    const url = `${ZILLOW_BASE}/homedetails/${zpid}_zpid/`;
    const details = {};
    // Fast path: Use ScraperAPI direct API (no browser needed)
    if (scraperApiKey) {
        try {
            const scraperUrl = `http://api.scraperapi.com?api_key=${scraperApiKey}&url=${encodeURIComponent(url)}&render=true&country_code=us`;
            const response = await fetch(scraperUrl, {
                signal: AbortSignal.timeout(30000) // 30s timeout for detail pages
            });
            if (response.ok) {
                const html = await response.text();
                // Extract Zestimate from HTML directly
                // Must be a proper dollar amount ($XXX,XXX format) near "Zestimate" text
                // Zestimates are typically 5-8 digit numbers (home values from $10,000 to $99,999,999)
                const zestimatePatterns = [
                    // Pattern 1: "Zestimate" followed by dollar amount
                    /Zestimate[^$]*\$\s*([\d,]{6,10})/i,
                    // Pattern 2: "$XXX,XXX" right after Zestimate
                    /Zestimate.*?>\s*\$?([\d,]{6,10})</i,
                    // Pattern 3: data attribute with zestimate value
                    /zestimate['":\s]+([\d,]{6,10})/i,
                    // Pattern 4: JSON-like "zestimate":XXX
                    /"zestimate"\s*:\s*(\d{5,9})/i,
                ];
                for (const pattern of zestimatePatterns) {
                    const match = html.match(pattern);
                    if (match) {
                        const value = parseInt(match[1].replace(/,/g, ''), 10);
                        // Validate it's a realistic home value ($10K - $100M)
                        if (value >= 10000 && value <= 100000000) {
                            details.zestimate = {
                                value,
                                date: new Date().toISOString(),
                                source: 'zillow',
                            };
                            log.info(`Found Zestimate: $${value.toLocaleString()}`);
                            break;
                        }
                    }
                }
                // Extract year built
                const yearMatch = html.match(/Year built.*?(\d{4})/i);
                if (yearMatch) {
                    details.yearBuilt = parseInt(yearMatch[1], 10);
                }
                // Extract lot size
                const lotMatch = html.match(/Lot.*?([\d,.]+)\s*(sqft|acres?)/i);
                if (lotMatch) {
                    details.lotSize = parseFloat(lotMatch[1].replace(/,/g, ''));
                }
                return details;
            }
        }
        catch (error) {
            log.warning(`ScraperAPI detail fetch failed for ${zpid}: ${error}`);
        }
    }
    // Slow path: Use browser (fallback)
    const page = await context.newPage();
    try {
        await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 30000 });
        await page.waitForTimeout(2000);
        // Extract Zestimate
        const zestimateResult = await extractWithHealing(page, selectors.zestimate, 'detail page');
        if (zestimateResult.value) {
            // Validate it's a realistic home value ($10K - $100M)
            // This prevents grabbing "11" from "11am" or similar
            const zestValue = typeof zestimateResult.value === 'number'
                ? zestimateResult.value
                : parseInt(String(zestimateResult.value).replace(/[$,]/g, ''), 10);
            if (zestValue >= 10000 && zestValue <= 100000000) {
                details.zestimate = {
                    value: zestValue,
                    date: new Date().toISOString(),
                    source: 'zillow',
                };
                log.info(`Browser extracted Zestimate: $${zestValue.toLocaleString()}`);
            }
            else {
                log.warning(`Invalid Zestimate value ${zestValue} - skipping (must be $10K-$100M)`);
            }
        }
        // Try to get year built
        const yearBuiltEl = await page.$('span:has-text("Year built") + span');
        if (yearBuiltEl) {
            const yearText = await yearBuiltEl.textContent();
            if (yearText) {
                details.yearBuilt = parseInt(yearText.match(/\d{4}/)?.[0] || '0', 10);
            }
        }
        // Try to get lot size
        const lotSizeEl = await page.$('span:has-text("Lot") + span');
        if (lotSizeEl) {
            const lotText = await lotSizeEl.textContent();
            if (lotText) {
                const match = lotText.match(/([\d,.]+)/);
                if (match) {
                    details.lotSize = parseFloat(match[1].replace(/,/g, ''));
                }
            }
        }
    }
    catch (error) {
        log.warning(`Browser detail fetch failed for ${zpid}: ${error}`);
    }
    finally {
        await page.close();
    }
    return details;
}
/**
 * Parallel detail fetcher - processes multiple properties at once
 */
async function fetchDetailsParallel(context, properties, selectors, stealthLevel, scraperApiKey, maxParallel = 3) {
    const chunks = [];
    for (let i = 0; i < properties.length; i += maxParallel) {
        chunks.push(properties.slice(i, i + maxParallel));
    }
    for (const chunk of chunks) {
        const promises = chunk.map(async (prop) => {
            if (prop.zpid) {
                try {
                    const details = await extractPropertyDetails(context, prop.zpid, selectors, stealthLevel, scraperApiKey);
                    Object.assign(prop, details);
                }
                catch (error) {
                    log.warning(`Failed to get details for ${prop.zpid}: ${error}`);
                }
            }
        });
        await Promise.all(promises);
        // Small delay between chunks to avoid overwhelming
        if (chunks.indexOf(chunk) < chunks.length - 1) {
            await new Promise(r => setTimeout(r, 1000));
        }
    }
}
/**
 * Main Zillow extraction function
 */
export async function extractFromZillow(context, input, twoCaptchaKey) {
    const startTime = Date.now();
    const result = {
        success: false,
        source: 'zillow',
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
    let selectors = await loadPersistedSelectors('zillow');
    if (!selectors) {
        selectors = initZillowSelectors();
    }
    const stealthLevel = input.stealthLevel || 'careful';
    try {
        // Create new page with fingerprint
        const page = await context.newPage();
        const fingerprint = getRandomFingerprint();
        // Inject fingerprint script
        await page.addInitScript(generateFingerprintScript(fingerprint));
        // Set viewport
        await page.setViewportSize(fingerprint.viewport);
        result.metrics.requestCount++;
        if (input.searchType === 'location' && input.location) {
            // Location-based search
            const searchUrl = buildSearchUrl(input);
            // Check if we have a ScraperAPI key for direct API mode (faster than proxy)
            const scraperApiKey = input.scraperApiKey;
            let usedScraperApi = false;
            const allProperties = [];
            if (scraperApiKey) {
                log.info('Using ScraperAPI direct API mode with pagination (faster, 99% success rate)');
                // ScraperAPI direct mode - need to fetch multiple pages via API calls
                // Zillow now shows ~9-10 results per page
                const maxPages = Math.ceil((input.maxResults || 100) / 8) + 2; // Conservative: 8 per page + buffer
                for (let pageNum = 1; pageNum <= maxPages && allProperties.length < (input.maxResults || 100); pageNum++) {
                    try {
                        // Build URL with page number - Zillow uses /2_p/, /3_p/ format
                        let pageUrl = searchUrl;
                        if (pageNum > 1) {
                            // Add page number to URL: /Denver-CO/ -> /Denver-CO/2_p/
                            pageUrl = searchUrl.replace(/\/$/, '') + `/${pageNum}_p/`;
                        }
                        log.info(`ScraperAPI fetching page ${pageNum}: ${pageUrl}`);
                        const scraperUrl = `http://api.scraperapi.com?api_key=${scraperApiKey}&url=${encodeURIComponent(pageUrl)}&render=true&country_code=us`;
                        const response = await fetch(scraperUrl, {
                            signal: AbortSignal.timeout(60000) // 60 second timeout per page
                        });
                        if (!response.ok) {
                            log.warning(`ScraperAPI page ${pageNum} returned status ${response.status}`);
                            break;
                        }
                        const html = await response.text();
                        log.info(`ScraperAPI page ${pageNum}: ${html.length} bytes`);
                        // Check if page has results or is empty/error
                        if (html.length < 50000 || html.includes('No matching results')) {
                            log.info(`Page ${pageNum} appears to have no results - stopping pagination`);
                            break;
                        }
                        usedScraperApi = true;
                        // ⚡ LIGHTNING FAST: Extract with Cheerio (no browser needed!)
                        // Processes 1.2MB HTML in <100ms instead of 45+ seconds
                        const startExtract = Date.now();
                        const pageProps = extractWithCheerio(html, (input.maxResults || 100) - allProperties.length);
                        log.info(`Cheerio extracted ${pageProps.length} properties in ${Date.now() - startExtract}ms`);
                        if (pageProps.length === 0) {
                            log.info(`Page ${pageNum} extracted 0 properties - stopping pagination`);
                            break;
                        }
                        // Add to results (avoiding duplicates)
                        const existingZpids = new Set(allProperties.map(p => p.zpid));
                        for (const prop of pageProps) {
                            if (!prop.zpid || !existingZpids.has(prop.zpid)) {
                                allProperties.push(prop);
                                if (prop.zpid)
                                    existingZpids.add(prop.zpid);
                            }
                        }
                        log.info(`Page ${pageNum}: extracted ${pageProps.length} properties (total: ${allProperties.length}/${input.maxResults || 100})`);
                        // Small delay between pages
                        if (pageNum < maxPages && allProperties.length < (input.maxResults || 100)) {
                            await new Promise(r => setTimeout(r, 2000 + Math.random() * 1000));
                        }
                    }
                    catch (scraperError) {
                        log.warning(`ScraperAPI page ${pageNum} error: ${scraperError}`);
                        if (pageNum === 1) {
                            // First page failed, will fall back to browser
                            break;
                        }
                        // Later pages failing is okay, we have some results
                    }
                }
                if (allProperties.length > 0) {
                    log.info(`ScraperAPI extraction complete: ${allProperties.length} properties`);
                    result.properties = allProperties.slice(0, input.maxResults || 100);
                    result.totalFound = result.properties.length;
                    result.extracted = result.properties.length;
                    result.success = true;
                    // Get property details if valuations requested
                    if (input.includeValuations && result.properties.length > 0) {
                        const propsWithZpid = result.properties.filter(p => p.zpid).slice(0, 10);
                        log.info(`Fetching detailed data for ${propsWithZpid.length} properties...`);
                        await fetchDetailsParallel(context, propsWithZpid, selectors, stealthLevel, scraperApiKey, 5);
                        result.metrics.requestCount += propsWithZpid.length;
                    }
                    result.metrics.durationMs = Date.now() - startTime;
                    await page.close();
                    await persistSelectors('zillow', selectors);
                    return result;
                }
            }
            // If ScraperAPI didn't work, try direct navigation
            if (!usedScraperApi) {
                log.info(`Falling back to direct navigation: ${searchUrl}`);
                try {
                    // Navigate with longer timeout
                    await page.goto(searchUrl, {
                        waitUntil: 'domcontentloaded',
                        timeout: 60000
                    });
                    // Wait a bit for JavaScript to render
                    await page.waitForTimeout(5000);
                    // Log page state
                    const pageTitle = await page.title();
                    const pageUrl = page.url();
                    log.info(`Page loaded: ${pageTitle}`, { url: pageUrl });
                    // Save screenshot BEFORE checking for blocks
                    const debugScreenshot = await page.screenshot({ fullPage: false });
                    const debugStore = await Actor.openKeyValueStore();
                    await debugStore.setValue('zillow-page-screenshot', debugScreenshot, { contentType: 'image/png' });
                    log.info('Saved page screenshot for debugging');
                    // Get page content for debugging
                    const bodyText = await page.locator('body').textContent().catch(() => '');
                    log.info(`Page body preview: ${bodyText?.substring(0, 500)}...`);
                    // Check for PerimeterX "Press & Hold" challenge
                    const pxCaptcha = await page.locator('#px-captcha, #px-captcha-wrapper, .px-captcha-container').first();
                    const hasPxCaptcha = await pxCaptcha.count() > 0;
                    if (hasPxCaptcha || pageTitle.toLowerCase().includes('denied') || pageTitle.toLowerCase().includes('human')) {
                        log.info('Detected PerimeterX challenge - attempting to solve...');
                        try {
                            // Wait for the CAPTCHA to fully render
                            await page.waitForTimeout(3000);
                            // Log what's inside the CAPTCHA container
                            const captchaHtml = await page.evaluate(() => {
                                const el = document.querySelector('#px-captcha') || document.querySelector('#px-captcha-wrapper');
                                return el ? el.innerHTML.substring(0, 500) : 'not found';
                            });
                            log.info(`CAPTCHA container content: ${captchaHtml}`);
                            // PerimeterX uses an iframe for the CAPTCHA
                            // First, check if there's an iframe and switch to it
                            const iframes = page.frames();
                            log.info(`Found ${iframes.length} frames on page`);
                            let captchaFrame = null;
                            for (const frame of iframes) {
                                const frameUrl = frame.url();
                                const frameName = frame.name();
                                log.info(`Frame: name="${frameName}", url="${frameUrl.substring(0, 100)}"`);
                                // Look for PerimeterX captcha iframe
                                if (frameUrl.includes('captcha') || frameUrl.includes('px-') || frameUrl.includes('HYx10rg3')) {
                                    captchaFrame = frame;
                                    log.info('Found CAPTCHA iframe!');
                                    break;
                                }
                            }
                            let captchaButton = null;
                            if (captchaFrame) {
                                // Work within the iframe
                                log.info('Searching for button inside CAPTCHA iframe...');
                                // Wait for iframe content
                                await page.waitForTimeout(2000);
                                // Try to find button in iframe
                                const frameButtonSelectors = [
                                    'button:has-text("Press")',
                                    '#px-captcha',
                                    '[role="button"]',
                                    'button',
                                ];
                                for (const selector of frameButtonSelectors) {
                                    try {
                                        const btn = captchaFrame.locator(selector).first();
                                        const count = await btn.count();
                                        log.info(`Iframe selector "${selector}": count=${count}`);
                                        if (count > 0) {
                                            captchaButton = btn;
                                            break;
                                        }
                                    }
                                    catch (e) {
                                        log.info(`Iframe selector "${selector}" error: ${e}`);
                                    }
                                }
                            }
                            // If no iframe button found, try the main page #px-captcha element
                            // (PerimeterX sometimes uses JS to make this clickable even without iframe)
                            if (!captchaButton) {
                                log.info('No iframe button - trying main page #px-captcha element...');
                                const mainButton = page.locator('#px-captcha').first();
                                if (await mainButton.count() > 0) {
                                    // Make sure the element is visible (remove display:none if needed)
                                    await page.evaluate(() => {
                                        const el = document.querySelector('#px-captcha');
                                        if (el) {
                                            el.style.display = 'block';
                                            const iframe = el.querySelector('iframe');
                                            if (iframe) {
                                                iframe.style.display = 'block';
                                            }
                                        }
                                    });
                                    await page.waitForTimeout(1000);
                                    captchaButton = mainButton;
                                }
                            }
                            if (captchaButton && await captchaButton.count() > 0) {
                                log.info('Found CAPTCHA element - simulating human Press & Hold interaction...');
                                // Get button position
                                const buttonBox = await captchaButton.boundingBox();
                                if (buttonBox) {
                                    // Move mouse to button with human-like movement
                                    const targetX = buttonBox.x + buttonBox.width / 2 + (Math.random() * 10 - 5);
                                    const targetY = buttonBox.y + buttonBox.height / 2 + (Math.random() * 5 - 2.5);
                                    // Simulate human mouse movement
                                    await page.mouse.move(targetX, targetY, { steps: 25 });
                                    await page.waitForTimeout(500 + Math.random() * 500);
                                    // Press and hold for 3-4 seconds (PerimeterX requires sustained press)
                                    await page.mouse.down();
                                    log.info('Holding button...');
                                    const holdTime = 3500 + Math.random() * 1000; // 3.5-4.5 seconds
                                    await page.waitForTimeout(holdTime);
                                    await page.mouse.up();
                                    log.info('Released button - waiting for verification...');
                                    // Wait for page to potentially reload or verify
                                    await page.waitForTimeout(3000);
                                    // Check if we're still blocked
                                    const newTitle = await page.title();
                                    const stillBlocked = newTitle.toLowerCase().includes('denied') ||
                                        newTitle.toLowerCase().includes('human') ||
                                        await page.locator('button:has-text("Press & Hold")').count() > 0;
                                    if (!stillBlocked) {
                                        log.info('CAPTCHA solved successfully! Proceeding with extraction...');
                                        // Save success screenshot
                                        const successScreenshot = await page.screenshot({ fullPage: false });
                                        await debugStore.setValue('zillow-captcha-solved', successScreenshot, { contentType: 'image/png' });
                                        // Wait for search results to load
                                        await page.waitForTimeout(3000);
                                    }
                                    else {
                                        log.warning('CAPTCHA challenge persisted after Press & Hold attempt');
                                        // Try 2Captcha if key available
                                        if (twoCaptchaKey) {
                                            log.info('Attempting 2Captcha solving...');
                                            const captchaSolution = await solve2Captcha(twoCaptchaKey, page.url());
                                            if (captchaSolution) {
                                                // Inject the CAPTCHA solution
                                                await page.evaluate((token) => {
                                                    const responseField = document.querySelector('#g-recaptcha-response');
                                                    if (responseField) {
                                                        responseField.value = token;
                                                        responseField.style.display = 'block';
                                                    }
                                                    // Try to trigger callback if available
                                                    if (window.___grecaptcha_cfg?.clients?.[0]?.U?.U?.callback) {
                                                        window.___grecaptcha_cfg.clients[0].U.U.callback(token);
                                                    }
                                                }, captchaSolution);
                                                await page.waitForTimeout(3000);
                                                // Check if solved
                                                const solvedTitle = await page.title();
                                                if (!solvedTitle.toLowerCase().includes('denied') && !solvedTitle.toLowerCase().includes('human')) {
                                                    log.info('2Captcha solution worked! Proceeding...');
                                                    const solvedScreenshot = await page.screenshot({ fullPage: false });
                                                    await debugStore.setValue('zillow-2captcha-solved', solvedScreenshot, { contentType: 'image/png' });
                                                }
                                                else {
                                                    log.warning('2Captcha solution did not work');
                                                    result.errors.push('Both Press & Hold and 2Captcha failed');
                                                    result.metrics.blockedCount++;
                                                    const blockedScreenshot = await page.screenshot({ fullPage: true });
                                                    await debugStore.setValue('zillow-blocked-screenshot', blockedScreenshot, { contentType: 'image/png' });
                                                    await page.close();
                                                    return result;
                                                }
                                            }
                                            else {
                                                log.warning('2Captcha could not solve the CAPTCHA');
                                                result.errors.push('Failed to solve PerimeterX challenge (Press & Hold + 2Captcha)');
                                                result.metrics.blockedCount++;
                                                const blockedScreenshot = await page.screenshot({ fullPage: true });
                                                await debugStore.setValue('zillow-blocked-screenshot', blockedScreenshot, { contentType: 'image/png' });
                                                await page.close();
                                                return result;
                                            }
                                        }
                                        else {
                                            // No 2Captcha key, report failure
                                            result.errors.push('CAPTCHA encountered - add scraperApiKey or twoCaptchaKey for automatic solving');
                                            result.metrics.blockedCount++;
                                            const blockedScreenshot = await page.screenshot({ fullPage: true });
                                            await debugStore.setValue('zillow-blocked-screenshot', blockedScreenshot, { contentType: 'image/png' });
                                            await page.close();
                                            return result;
                                        }
                                    }
                                }
                            }
                            else {
                                // Different type of block - maybe need to wait
                                log.warning('No Press & Hold button found - may be a different challenge type');
                            }
                        }
                        catch (captchaError) {
                            log.error(`CAPTCHA solving error: ${captchaError}`);
                        }
                    }
                    // Check for other blocking scenarios
                    const blockedIndicators = [
                        'Access Denied',
                        'unusual traffic',
                        'blocked',
                        'Pardon Our Interruption',
                    ];
                    const pageContent = bodyText?.toLowerCase() || '';
                    let isBlocked = false;
                    let blockReason = '';
                    // Only check for hard blocks (not CAPTCHA which we tried to solve)
                    for (const indicator of blockedIndicators) {
                        if (pageContent.includes(indicator.toLowerCase()) && !pageContent.includes('press & hold')) {
                            isBlocked = true;
                            blockReason = indicator;
                            break;
                        }
                    }
                    if (isBlocked) {
                        result.errors.push(`Blocked by Zillow: "${blockReason}"`);
                        result.metrics.blockedCount++;
                        log.error('BLOCKED:', { reason: blockReason });
                        // Save blocked screenshot
                        const blockedScreenshot = await page.screenshot({ fullPage: true });
                        await debugStore.setValue('zillow-blocked-screenshot', blockedScreenshot, { contentType: 'image/png' });
                        await page.close();
                        return result;
                    }
                    // Check if we're on the search results page
                    const hasResults = await page.locator('[data-test="property-card"]').count() ||
                        await page.locator('article[data-test="property-card"]').count() ||
                        await page.locator('.property-card').count() ||
                        await page.locator('[class*="StyledPropertyCard"]').count() ||
                        await page.locator('[class*="ListItem"]').count() ||
                        await page.locator('[class*="property"]').count();
                    log.info(`Property card count: ${hasResults}`);
                    if (hasResults === 0) {
                        // Try scrolling to trigger lazy loading
                        log.info('No property cards found, trying to scroll...');
                        await page.evaluate(() => window.scrollBy(0, 500));
                        await page.waitForTimeout(3000);
                        // Save another screenshot after scroll
                        const scrollScreenshot = await page.screenshot({ fullPage: false });
                        await debugStore.setValue('zillow-after-scroll', scrollScreenshot, { contentType: 'image/png' });
                    }
                }
                catch (navError) {
                    log.error(`Navigation failed: ${navError}`);
                    result.errors.push(`Navigation error: ${navError}`);
                    // Save error screenshot
                    try {
                        const errorScreenshot = await page.screenshot({ fullPage: false });
                        const errorStore = await Actor.openKeyValueStore();
                        await errorStore.setValue('zillow-error-screenshot', errorScreenshot, { contentType: 'image/png' });
                    }
                    catch { }
                    await page.close();
                    return result;
                }
            } // End of if (!usedScraperApi) block
            // Extract search results (works for both cache and live)
            const properties = await extractSearchResults(page, selectors, input.maxResults || 100, stealthLevel).catch(async (extractError) => {
                log.error(`Extraction error: ${extractError}`);
                result.errors.push(`Extraction failed: ${extractError}`);
                return [];
            });
            result.properties = properties;
            result.totalFound = properties.length;
            result.extracted = properties.length;
            // Get property details if valuations requested (PARALLEL for speed)
            if (input.includeValuations && properties.length > 0) {
                const propsWithZpid = properties.filter(p => p.zpid).slice(0, 10);
                log.info(`Fetching detailed data for ${propsWithZpid.length} properties (parallel)...`);
                const scraperApiKey = input.scraperApiKey;
                await fetchDetailsParallel(context, propsWithZpid, selectors, stealthLevel, scraperApiKey, scraperApiKey ? 5 : 2 // More parallelism with ScraperAPI
                );
                result.metrics.requestCount += propsWithZpid.length;
                log.info(`Detail fetching complete for ${propsWithZpid.length} properties`);
            }
        }
        else if (input.searchType === 'zpid' && input.zpids) {
            // Direct ZPID lookup - use parallel fetching
            const scraperApiKey = input.scraperApiKey;
            const zpidProps = input.zpids.slice(0, input.maxResults || 100).map(zpid => ({
                id: zpid,
                zpid,
                address: { street: '', city: '', state: '', zip: '' },
                formattedAddress: '',
                listPrice: 0,
                status: 'active',
                propertyType: 'single_family',
                beds: 0,
                baths: 0,
                sources: ['zillow'],
                confidence: 1,
                lastUpdated: new Date().toISOString(),
                extractedAt: new Date().toISOString(),
            }));
            log.info(`Fetching details for ${zpidProps.length} ZPIDs (parallel)...`);
            await fetchDetailsParallel(context, zpidProps, selectors, stealthLevel, scraperApiKey, scraperApiKey ? 5 : 2);
            result.properties = zpidProps;
            result.metrics.requestCount += zpidProps.length;
            result.totalFound = result.properties.length;
            result.extracted = result.properties.length;
        }
        else if (input.searchType === 'url' && input.urls) {
            // Direct URL extraction - extract ZPIDs and use parallel fetching
            const scraperApiKey = input.scraperApiKey;
            const urlProps = [];
            for (const url of input.urls.slice(0, input.maxResults || 100)) {
                const zpidMatch = url.match(/(\d{7,})/);
                const zpid = zpidMatch ? zpidMatch[1] : undefined;
                if (zpid) {
                    urlProps.push({
                        id: zpid,
                        zpid,
                        address: { street: '', city: '', state: '', zip: '' },
                        formattedAddress: '',
                        listPrice: 0,
                        status: 'active',
                        propertyType: 'single_family',
                        beds: 0,
                        baths: 0,
                        sources: ['zillow'],
                        confidence: 1,
                        lastUpdated: new Date().toISOString(),
                        extractedAt: new Date().toISOString(),
                    });
                }
            }
            if (urlProps.length > 0) {
                log.info(`Fetching details for ${urlProps.length} URLs (parallel)...`);
                await fetchDetailsParallel(context, urlProps, selectors, stealthLevel, scraperApiKey, scraperApiKey ? 5 : 2);
                result.properties = urlProps;
                result.metrics.requestCount += urlProps.length;
            }
            result.totalFound = result.properties.length;
            result.extracted = result.properties.length;
        }
        await page.close();
        result.success = result.properties.length > 0;
        // Persist updated selectors
        await persistSelectors('zillow', selectors);
    }
    catch (error) {
        result.errors.push(`Zillow extraction failed: ${error}`);
    }
    result.metrics.durationMs = Date.now() - startTime;
    return result;
}
//# sourceMappingURL=zillow.js.map