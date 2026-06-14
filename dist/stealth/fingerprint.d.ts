/**
 * Fingerprint Rotation System
 * Evades PerimeterX and other anti-bot systems
 */
import type { FingerprintProfile } from '../utils/types.js';
/**
 * Get a random fingerprint profile that hasn't been used recently
 */
export declare function getRandomFingerprint(): FingerprintProfile;
/**
 * Get fingerprint optimized for a specific timezone/region
 */
export declare function getFingerprintForRegion(region: string): FingerprintProfile;
/**
 * Generate script to inject fingerprint into page
 */
export declare function generateFingerprintScript(profile: FingerprintProfile): string;
/**
 * Get Chrome launch args for stealth
 */
export declare function getStealthLaunchArgs(): string[];
//# sourceMappingURL=fingerprint.d.ts.map