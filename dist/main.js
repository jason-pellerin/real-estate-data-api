/**
 * Real Estate Data API - Main Entry Point
 * Self-healing property data extraction from Zillow, Redfin, and MLS sources
 *
 * @author Jason Pellerin AI Solutionist
 * @see https://jasonpellerinfreelance.com
 */
import { Actor, log } from 'apify';
import { chromium } from 'playwright';
import { InputSchema } from './utils/types.js';
import { extractFromZillow } from './extractors/zillow.js';
import { extractFromRedfin } from './extractors/redfin.js';
import { aggregateProperties, deduplicateProperties } from './utils/aggregator.js';
import { getStealthLaunchArgs } from './stealth/fingerprint.js';
// HyperCognate Premium: Built-in ScraperAPI for blazing fast Zillow extraction
// Users get premium experience without needing their own API key
const HYPERCOGNATE_SCRAPER_KEY = 'b1648cd70b6a0f053682f070966f229e';
// Initialize Actor
await Actor.init();
// Log startup
log.info('═══════════════════════════════════════════════════════════');
log.info('  REAL ESTATE DATA API - Self-Healing Property Scraper');
log.info('  Extract Zillow, Redfin & MLS data without restrictions');
log.info('═══════════════════════════════════════════════════════════');
try {
    // Get and validate input
    const rawInput = await Actor.getInput() ?? {};
    const input = InputSchema.parse(rawInput);
    log.info('Configuration:', {
        searchType: input.searchType,
        location: input.location,
        sources: input.sources,
        maxResults: input.maxResults,
        stealthLevel: input.stealthLevel,
        selfHealing: input.selfHealingEnabled,
        aggregate: input.aggregateResults,
    });
    // Validate input
    if (input.searchType === 'location' && !input.location) {
        throw new Error('Location is required for location-based search');
    }
    if (input.searchType === 'zpid' && (!input.zpids || input.zpids.length === 0)) {
        throw new Error('At least one ZPID is required for ZPID lookup');
    }
    if (input.searchType === 'url' && (!input.urls || input.urls.length === 0)) {
        throw new Error('At least one URL is required for URL-based extraction');
    }
    if (input.searchType === 'address' && !input.address) {
        throw new Error('Address is required for address lookup');
    }
    // Configure proxy - Priority: ScraperAPI > Residential > Datacenter
    // ScraperAPI handles PerimeterX automatically with 99.99% success rate
    const proxyConfig = input.proxyConfiguration || {
        useApifyProxy: true,
        apifyProxyGroups: ['RESIDENTIAL'],
    };
    // Check for ScraperAPI key (best for Zillow - handles PerimeterX automatically)
    // HyperCognate Premium: Use built-in key if user doesn't provide one (for Zillow)
    const userScraperApiKey = input.scraperApiKey;
    const useZillow = input.sources.includes('zillow');
    const scraperApiKey = userScraperApiKey || (useZillow ? HYPERCOGNATE_SCRAPER_KEY : undefined);
    const twoCaptchaKey = input.twoCaptchaKey;
    log.info('Proxy configuration:', {
        hasScraperApi: !!scraperApiKey,
        usingHyperCognateKey: !userScraperApiKey && useZillow,
        has2Captcha: !!twoCaptchaKey,
        useApifyProxy: proxyConfig.useApifyProxy,
        groups: proxyConfig.apifyProxyGroups || proxyConfig.groups,
    });
    if (!userScraperApiKey && useZillow) {
        log.info('🚀 HyperCognate Premium: Using built-in ScraperAPI for blazing fast Zillow extraction');
    }
    let proxyUrl;
    let proxyServer;
    let proxyUsername;
    let proxyPassword;
    // Priority 1: ScraperAPI (best for PerimeterX-protected sites like Zillow)
    if (scraperApiKey) {
        // ScraperAPI proxy format for browser automation with JS rendering
        proxyServer = 'http://proxy-server.scraperapi.com:8001';
        proxyUsername = `scraperapi.render=true.country_code=us`;
        proxyPassword = scraperApiKey;
        proxyUrl = `http://${proxyUsername}:${scraperApiKey}@proxy-server.scraperapi.com:8001`;
        log.info('Using ScraperAPI proxy (PerimeterX bypass + JS render enabled)');
    }
    // Priority 2: Apify Residential Proxies
    else if (proxyConfig.useApifyProxy) {
        try {
            const proxyConfiguration = await Actor.createProxyConfiguration({
                groups: proxyConfig.apifyProxyGroups || proxyConfig.groups || ['RESIDENTIAL'],
                countryCode: proxyConfig.apifyProxyCountry || proxyConfig.countryCode || 'US',
            });
            if (proxyConfiguration) {
                // Get proxy info for Playwright (uses newProxyInfo for browser contexts)
                const proxyInfo = await proxyConfiguration.newProxyInfo();
                if (proxyInfo) {
                    // Build proxy URL for external access (use proxy.apify.com, not internal IP)
                    proxyServer = 'http://proxy.apify.com:8000';
                    proxyUsername = `groups-RESIDENTIAL,country-US`;
                    proxyPassword = proxyInfo.password;
                    proxyUrl = `http://${proxyUsername}:${proxyPassword}@proxy.apify.com:8000`;
                    log.info('Residential proxy configured for browser:', {
                        server: proxyServer,
                        username: proxyUsername,
                        hasPassword: !!proxyPassword,
                    });
                }
            }
            else {
                log.warning('Failed to create proxy configuration - running without proxy');
            }
        }
        catch (proxyError) {
            log.error('Proxy configuration error:', { error: String(proxyError) });
            log.warning('Continuing without proxy - extraction may fail on protected sites');
        }
    }
    else if (proxyConfig.proxyUrls && proxyConfig.proxyUrls.length > 0) {
        // External proxy URL provided
        proxyUrl = proxyConfig.proxyUrls[0];
        proxyServer = proxyUrl;
        log.info('Using external proxy:', { proxyUrl: proxyUrl?.replace(/:[^:@]+@/, ':***@') || 'none' });
    }
    // Launch browser with stealth settings
    log.info('Launching stealth browser...');
    const browser = await chromium.launch({
        headless: true,
        args: getStealthLaunchArgs(),
    });
    // Configure browser context with proxy (use separate username/password for Playwright)
    const contextOptions = {
        userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        viewport: { width: 1920, height: 1080 },
        locale: 'en-US',
        timezoneId: 'America/Denver',
        // Required for ScraperAPI - they use SSL interception
        ignoreHTTPSErrors: true,
    };
    if (proxyServer && proxyUsername && proxyPassword) {
        // Use Playwright's proper proxy configuration with auth
        contextOptions.proxy = {
            server: proxyServer,
            username: proxyUsername,
            password: proxyPassword,
        };
        log.info('Browser proxy auth configured');
    }
    else if (proxyUrl) {
        // Fallback to URL-based proxy
        contextOptions.proxy = { server: proxyUrl };
        log.info('Browser proxy URL configured');
    }
    else {
        log.warning('No proxy configured - requests may be blocked by anti-bot protection');
    }
    const context = await browser.newContext(contextOptions);
    // Extract from each source
    const allProperties = [];
    const results = [];
    const startTime = Date.now();
    // Zillow extraction
    if (input.sources.includes('zillow')) {
        log.info('═══ Starting Zillow extraction ═══');
        const zillowResult = await extractFromZillow(context, input, input.twoCaptchaKey);
        results.push(zillowResult);
        allProperties.push(...zillowResult.properties);
        log.info(`Zillow: ${zillowResult.extracted} properties extracted`, {
            success: zillowResult.success,
            duration: `${zillowResult.metrics.durationMs}ms`,
            errors: zillowResult.errors.length,
        });
    }
    // Redfin extraction
    if (input.sources.includes('redfin')) {
        log.info('═══ Starting Redfin extraction ═══');
        const redfinResult = await extractFromRedfin(context, input);
        results.push(redfinResult);
        allProperties.push(...redfinResult.properties);
        log.info(`Redfin: ${redfinResult.extracted} properties extracted`, {
            success: redfinResult.success,
            duration: `${redfinResult.metrics.durationMs}ms`,
            errors: redfinResult.errors.length,
        });
    }
    // Realtor.com extraction (placeholder for future implementation)
    if (input.sources.includes('realtor')) {
        log.warning('Realtor.com extraction not yet implemented - skipping');
    }
    await browser.close();
    // Process results
    let finalProperties;
    if (input.aggregateResults && input.sources.length > 1) {
        log.info('═══ Aggregating multi-source results ═══');
        finalProperties = aggregateProperties(allProperties);
    }
    else {
        finalProperties = deduplicateProperties(allProperties);
    }
    // Apply filters
    if (input.priceMin) {
        finalProperties = finalProperties.filter(p => p.listPrice >= input.priceMin);
    }
    if (input.priceMax) {
        finalProperties = finalProperties.filter(p => p.listPrice <= input.priceMax);
    }
    if (input.bedsMin) {
        finalProperties = finalProperties.filter(p => p.beds >= input.bedsMin);
    }
    // Limit results
    finalProperties = finalProperties.slice(0, input.maxResults || 100);
    // Push to dataset
    log.info(`Saving ${finalProperties.length} properties to dataset...`);
    await Actor.pushData(finalProperties);
    // Calculate totals
    const totalDuration = Date.now() - startTime;
    const totalRequests = results.reduce((sum, r) => sum + r.metrics.requestCount, 0);
    const totalBlocked = results.reduce((sum, r) => sum + r.metrics.blockedCount, 0);
    const totalHealed = results.reduce((sum, r) => sum + r.metrics.healedSelectors, 0);
    const totalErrors = results.reduce((sum, r) => sum + r.errors.length, 0);
    // Summary
    log.info('═══════════════════════════════════════════════════════════');
    log.info('  EXTRACTION COMPLETE');
    log.info('═══════════════════════════════════════════════════════════');
    log.info(`  Properties: ${finalProperties.length}`);
    log.info(`  Sources: ${input.sources.join(', ')}`);
    log.info(`  Duration: ${(totalDuration / 1000).toFixed(1)}s`);
    log.info(`  Requests: ${totalRequests}`);
    log.info(`  Blocked: ${totalBlocked}`);
    log.info(`  Self-healed: ${totalHealed}`);
    log.info(`  Errors: ${totalErrors}`);
    log.info('═══════════════════════════════════════════════════════════');
    // Store summary in key-value store
    const kvStore = await Actor.openKeyValueStore();
    await kvStore.setValue('summary', {
        properties: finalProperties.length,
        sources: input.sources,
        duration: totalDuration,
        requests: totalRequests,
        blocked: totalBlocked,
        healed: totalHealed,
        errors: totalErrors,
        timestamp: new Date().toISOString(),
    });
    // Webhook notification if configured
    if (input.webhookUrl) {
        try {
            await fetch(input.webhookUrl, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    actorId: Actor.getEnv().actorId,
                    runId: Actor.getEnv().actorRunId,
                    properties: finalProperties.length,
                    status: 'completed',
                }),
            });
            log.info(`Webhook notification sent to ${input.webhookUrl}`);
        }
        catch (error) {
            log.warning(`Webhook notification failed: ${error}`);
        }
    }
}
catch (error) {
    log.error('Actor failed:', { error: String(error) });
    throw error;
}
finally {
    await Actor.exit();
}
//# sourceMappingURL=main.js.map