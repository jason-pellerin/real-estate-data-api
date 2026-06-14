/**
 * Multi-Source Data Aggregator
 * Merges property data from Zillow, Redfin, and other sources
 */
import { log } from 'apify';
/**
 * Parse address into components for matching
 */
function parseAddress(address) {
    const normalized = address.toLowerCase().trim();
    // Extract ZIP code
    const zipMatch = normalized.match(/\b(\d{5})(?:-\d{4})?\b/);
    const zip = zipMatch ? zipMatch[1] : '';
    // Split address
    const parts = normalized.split(',').map(p => p.trim());
    // Parse street
    const streetParts = (parts[0] || '').split(' ');
    const streetNumber = streetParts[0]?.match(/^\d+/) ? streetParts[0] : '';
    const streetName = streetNumber ? streetParts.slice(1).join(' ') : parts[0];
    // City and state
    const city = parts[1] || '';
    const statePart = parts[2] || '';
    const state = statePart.split(' ')[0] || '';
    return {
        streetNumber,
        streetName: streetName.replace(/\b(st|street|ave|avenue|rd|road|dr|drive|ln|lane|ct|court|blvd|boulevard)\b\.?/g, '').trim(),
        city,
        state,
        zip,
    };
}
/**
 * Calculate similarity score between two addresses
 */
function addressSimilarity(addr1, addr2) {
    const p1 = parseAddress(addr1);
    const p2 = parseAddress(addr2);
    let score = 0;
    let maxScore = 0;
    // ZIP code (high weight)
    maxScore += 30;
    if (p1.zip && p2.zip && p1.zip === p2.zip)
        score += 30;
    // Street number (high weight)
    maxScore += 25;
    if (p1.streetNumber && p2.streetNumber && p1.streetNumber === p2.streetNumber)
        score += 25;
    // Street name (medium weight, fuzzy)
    maxScore += 25;
    if (p1.streetName && p2.streetName) {
        // Levenshtein-ish comparison
        const longer = p1.streetName.length > p2.streetName.length ? p1.streetName : p2.streetName;
        const shorter = p1.streetName.length > p2.streetName.length ? p2.streetName : p1.streetName;
        if (longer.includes(shorter) || shorter.includes(longer)) {
            score += 25;
        }
        else {
            // Check word overlap
            const words1 = new Set(p1.streetName.split(' '));
            const words2 = new Set(p2.streetName.split(' '));
            const overlap = [...words1].filter(w => words2.has(w)).length;
            const total = new Set([...words1, ...words2]).size;
            score += Math.round(25 * (overlap / total));
        }
    }
    // City (medium weight)
    maxScore += 15;
    if (p1.city && p2.city && p1.city === p2.city)
        score += 15;
    // State (low weight)
    maxScore += 5;
    if (p1.state && p2.state && p1.state === p2.state)
        score += 5;
    return maxScore > 0 ? score / maxScore : 0;
}
/**
 * Find matching properties across sources
 */
function findMatches(properties, threshold = 0.8) {
    const matches = new Map();
    const assigned = new Set();
    for (let i = 0; i < properties.length; i++) {
        const prop = properties[i];
        if (assigned.has(prop.id))
            continue;
        const group = [prop];
        assigned.add(prop.id);
        // Find matches
        for (let j = i + 1; j < properties.length; j++) {
            const other = properties[j];
            if (assigned.has(other.id))
                continue;
            // Skip if same source
            if (prop.sources[0] === other.sources[0])
                continue;
            const similarity = addressSimilarity(prop.formattedAddress, other.formattedAddress);
            if (similarity >= threshold) {
                group.push(other);
                assigned.add(other.id);
            }
        }
        // Generate canonical ID
        const canonicalId = group
            .sort((a, b) => a.id.localeCompare(b.id))
            .map(p => p.id)
            .join('_');
        matches.set(canonicalId, group);
    }
    return matches;
}
/**
 * Merge multiple property records into one
 */
function mergeProperties(properties) {
    if (properties.length === 1)
        return properties[0];
    // Prefer Zillow data for primary fields
    const zillow = properties.find(p => p.sources[0] === 'zillow');
    const redfin = properties.find(p => p.sources[0] === 'redfin');
    const realtor = properties.find(p => p.sources[0] === 'realtor');
    // Start with Zillow or first available
    const base = zillow || redfin || realtor || properties[0];
    // Merge IDs
    const merged = {
        ...base,
        id: properties.map(p => p.id).sort().join('_'),
        zpid: zillow?.zpid || properties.find(p => p.zpid)?.zpid,
        redfinId: redfin?.redfinId || properties.find(p => p.redfinId)?.redfinId,
        realtorId: realtor?.realtorId || properties.find(p => p.realtorId)?.realtorId,
    };
    // Merge sources
    merged.sources = [...new Set(properties.flatMap(p => p.sources))];
    // Merge valuations
    if (zillow?.zestimate)
        merged.zestimate = zillow.zestimate;
    if (redfin?.redfinEstimate)
        merged.redfinEstimate = redfin.redfinEstimate;
    // Best data for each field (prefer non-zero values)
    merged.listPrice = properties.reduce((best, p) => p.listPrice > 0 ? (best === 0 ? p.listPrice : Math.min(best, p.listPrice)) : best, 0);
    merged.beds = properties.reduce((best, p) => p.beds > 0 ? p.beds : best, 0);
    merged.baths = properties.reduce((best, p) => p.baths > 0 ? p.baths : best, 0);
    merged.sqft = properties.find(p => p.sqft && p.sqft > 0)?.sqft;
    merged.yearBuilt = properties.find(p => p.yearBuilt && p.yearBuilt > 0)?.yearBuilt;
    merged.lotSize = properties.find(p => p.lotSize && p.lotSize > 0)?.lotSize;
    // Scores (average if multiple)
    const walkScores = properties.filter(p => p.walkScore).map(p => p.walkScore);
    if (walkScores.length > 0) {
        merged.walkScore = Math.round(walkScores.reduce((a, b) => a + b, 0) / walkScores.length);
    }
    // Calculate confidence based on source agreement
    let agreementScore = 0;
    let totalChecks = 0;
    // Check price agreement
    const prices = properties.filter(p => p.listPrice > 0).map(p => p.listPrice);
    if (prices.length > 1) {
        const avgPrice = prices.reduce((a, b) => a + b, 0) / prices.length;
        const variance = prices.reduce((sum, p) => sum + Math.abs(p - avgPrice), 0) / prices.length;
        const priceAgreement = 1 - Math.min(variance / avgPrice, 1);
        agreementScore += priceAgreement;
        totalChecks++;
    }
    // Check beds/baths agreement
    const bedCounts = properties.filter(p => p.beds > 0).map(p => p.beds);
    if (bedCounts.length > 1) {
        const allSame = bedCounts.every(b => b === bedCounts[0]);
        agreementScore += allSame ? 1 : 0.5;
        totalChecks++;
    }
    // Check sqft agreement
    const sqfts = properties.filter(p => p.sqft && p.sqft > 0).map(p => p.sqft);
    if (sqfts.length > 1) {
        const avgSqft = sqfts.reduce((a, b) => a + b, 0) / sqfts.length;
        const variance = sqfts.reduce((sum, s) => sum + Math.abs(s - avgSqft), 0) / sqfts.length;
        const sqftAgreement = 1 - Math.min(variance / avgSqft, 1);
        agreementScore += sqftAgreement;
        totalChecks++;
    }
    merged.confidence = totalChecks > 0
        ? Math.round((agreementScore / totalChecks + merged.sources.length * 0.2) * 100) / 100
        : 0.5 + merged.sources.length * 0.2;
    merged.confidence = Math.min(merged.confidence, 1);
    merged.lastUpdated = new Date().toISOString();
    return merged;
}
/**
 * Aggregate properties from multiple sources
 */
export function aggregateProperties(properties) {
    if (properties.length === 0)
        return [];
    // Group by matching addresses
    const matches = findMatches(properties);
    // Merge each group
    const aggregated = [];
    for (const [id, group] of matches) {
        const merged = mergeProperties(group);
        aggregated.push(merged);
        if (group.length > 1) {
            log.info(`Merged ${group.length} records for ${merged.formattedAddress} (confidence: ${merged.confidence})`);
        }
    }
    // Sort by confidence, then price
    aggregated.sort((a, b) => {
        if (b.confidence !== a.confidence)
            return b.confidence - a.confidence;
        return b.listPrice - a.listPrice;
    });
    log.info(`Aggregation complete: ${properties.length} records → ${aggregated.length} unique properties`);
    return aggregated;
}
/**
 * Deduplicate properties from same source
 */
export function deduplicateProperties(properties) {
    const seen = new Map();
    for (const prop of properties) {
        // Use ZPID or address hash as key
        const key = prop.zpid || prop.redfinId || prop.formattedAddress.toLowerCase().replace(/\s+/g, '');
        if (!seen.has(key)) {
            seen.set(key, prop);
        }
        else {
            // Keep the one with more data
            const existing = seen.get(key);
            const existingScore = Object.values(existing).filter(v => v != null && v !== '').length;
            const newScore = Object.values(prop).filter(v => v != null && v !== '').length;
            if (newScore > existingScore) {
                seen.set(key, prop);
            }
        }
    }
    return Array.from(seen.values());
}
//# sourceMappingURL=aggregator.js.map