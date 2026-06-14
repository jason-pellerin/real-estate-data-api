/**
 * Fingerprint Rotation System
 * Evades PerimeterX and other anti-bot systems
 */
// Realistic browser fingerprint profiles
const FINGERPRINT_PROFILES = [
    // Windows Chrome (most common)
    {
        id: 'win-chrome-1',
        userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        viewport: { width: 1920, height: 1080 },
        platform: 'Win32',
        language: 'en-US',
        timezone: 'America/Denver',
        webglVendor: 'Google Inc. (NVIDIA)',
        webglRenderer: 'ANGLE (NVIDIA, NVIDIA GeForce RTX 3070 Direct3D11 vs_5_0 ps_5_0, D3D11)',
        hardwareConcurrency: 8,
        deviceMemory: 8,
    },
    {
        id: 'win-chrome-2',
        userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/121.0.0.0 Safari/537.36',
        viewport: { width: 1536, height: 864 },
        platform: 'Win32',
        language: 'en-US',
        timezone: 'America/New_York',
        webglVendor: 'Google Inc. (Intel)',
        webglRenderer: 'ANGLE (Intel, Intel(R) UHD Graphics 630 Direct3D11 vs_5_0 ps_5_0, D3D11)',
        hardwareConcurrency: 4,
        deviceMemory: 8,
    },
    // macOS Chrome
    {
        id: 'mac-chrome-1',
        userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        viewport: { width: 1440, height: 900 },
        platform: 'MacIntel',
        language: 'en-US',
        timezone: 'America/Los_Angeles',
        webglVendor: 'Google Inc. (Apple)',
        webglRenderer: 'ANGLE (Apple, Apple M1 Pro, OpenGL 4.1)',
        hardwareConcurrency: 10,
        deviceMemory: 8,
    },
    // macOS Safari
    {
        id: 'mac-safari-1',
        userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15',
        viewport: { width: 1680, height: 1050 },
        platform: 'MacIntel',
        language: 'en-US',
        timezone: 'America/Chicago',
        webglVendor: 'Apple Inc.',
        webglRenderer: 'Apple M2',
        hardwareConcurrency: 8,
        deviceMemory: 8,
    },
    // Windows Edge
    {
        id: 'win-edge-1',
        userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36 Edg/120.0.0.0',
        viewport: { width: 1366, height: 768 },
        platform: 'Win32',
        language: 'en-US',
        timezone: 'America/Phoenix',
        webglVendor: 'Google Inc. (AMD)',
        webglRenderer: 'ANGLE (AMD, AMD Radeon RX 6700 XT Direct3D11 vs_5_0 ps_5_0, D3D11)',
        hardwareConcurrency: 6,
        deviceMemory: 16,
    },
];
// Track which profiles have been used recently
const recentlyUsed = new Set();
const MAX_RECENT = 3;
/**
 * Get a random fingerprint profile that hasn't been used recently
 */
export function getRandomFingerprint() {
    // Filter out recently used profiles
    const available = FINGERPRINT_PROFILES.filter(p => !recentlyUsed.has(p.id));
    // If all profiles used recently, reset
    if (available.length === 0) {
        recentlyUsed.clear();
        return FINGERPRINT_PROFILES[Math.floor(Math.random() * FINGERPRINT_PROFILES.length)];
    }
    // Pick random from available
    const profile = available[Math.floor(Math.random() * available.length)];
    // Track usage
    recentlyUsed.add(profile.id);
    if (recentlyUsed.size > MAX_RECENT) {
        const oldest = Array.from(recentlyUsed)[0];
        if (oldest)
            recentlyUsed.delete(oldest);
    }
    return profile;
}
/**
 * Get fingerprint optimized for a specific timezone/region
 */
export function getFingerprintForRegion(region) {
    const timezoneMap = {
        'east': 'America/New_York',
        'central': 'America/Chicago',
        'mountain': 'America/Denver',
        'west': 'America/Los_Angeles',
        'pacific': 'America/Los_Angeles',
    };
    const targetTz = timezoneMap[region.toLowerCase()] || 'America/Denver';
    // Find matching timezone profile, or return random
    const matching = FINGERPRINT_PROFILES.filter(p => p.timezone === targetTz);
    if (matching.length > 0) {
        return matching[Math.floor(Math.random() * matching.length)];
    }
    return getRandomFingerprint();
}
/**
 * Generate script to inject fingerprint into page
 */
export function generateFingerprintScript(profile) {
    return `
    // Override navigator properties
    Object.defineProperty(navigator, 'platform', { get: () => '${profile.platform}' });
    Object.defineProperty(navigator, 'hardwareConcurrency', { get: () => ${profile.hardwareConcurrency} });
    Object.defineProperty(navigator, 'deviceMemory', { get: () => ${profile.deviceMemory} });
    Object.defineProperty(navigator, 'language', { get: () => '${profile.language}' });
    Object.defineProperty(navigator, 'languages', { get: () => ['${profile.language}', 'en'] });
    
    // Override WebGL
    const getParameter = WebGLRenderingContext.prototype.getParameter;
    WebGLRenderingContext.prototype.getParameter = function(parameter) {
      if (parameter === 37445) return '${profile.webglVendor}';
      if (parameter === 37446) return '${profile.webglRenderer}';
      return getParameter.call(this, parameter);
    };
    
    // Override timezone
    const DateTimeFormat = Intl.DateTimeFormat;
    Intl.DateTimeFormat = function(locales, options) {
      options = options || {};
      options.timeZone = '${profile.timezone}';
      return new DateTimeFormat(locales, options);
    };
    
    // Remove automation indicators
    Object.defineProperty(navigator, 'webdriver', { get: () => undefined });
    delete window.cdc_adoQpoasnfa76pfcZLmcfl_Array;
    delete window.cdc_adoQpoasnfa76pfcZLmcfl_Promise;
    delete window.cdc_adoQpoasnfa76pfcZLmcfl_Symbol;
  `;
}
/**
 * Get Chrome launch args for stealth
 */
export function getStealthLaunchArgs() {
    return [
        '--disable-blink-features=AutomationControlled',
        '--disable-features=IsolateOrigins,site-per-process',
        '--disable-site-isolation-trials',
        '--disable-web-security',
        '--disable-setuid-sandbox',
        '--no-sandbox',
        '--disable-infobars',
        '--window-position=0,0',
        '--ignore-certifcate-errors',
        '--ignore-certifcate-errors-spki-list',
    ];
}
//# sourceMappingURL=fingerprint.js.map