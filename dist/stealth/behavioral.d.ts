/**
 * Behavioral Simulation
 * Human-like interactions to evade bot detection
 */
import type { Page } from 'playwright';
import { type StealthLevel } from '../utils/types.js';
/**
 * Random delay between min and max milliseconds
 */
export declare function randomDelay(min: number, max: number): Promise<void>;
/**
 * Wait with human-like variation based on stealth level
 */
export declare function humanWait(level: StealthLevel): Promise<void>;
/**
 * Type text like a human with variable speed
 */
export declare function humanType(page: Page, selector: string, text: string, level: StealthLevel): Promise<void>;
/**
 * Scroll naturally through the page
 */
export declare function humanScroll(page: Page, distance: number, level: StealthLevel): Promise<void>;
/**
 * Move mouse naturally to an element
 */
export declare function humanMouseMove(page: Page, selector: string): Promise<void>;
/**
 * Click with human-like behavior
 */
export declare function humanClick(page: Page, selector: string, level: StealthLevel): Promise<void>;
/**
 * Simulate reading a page (scroll and pause)
 */
export declare function simulateReading(page: Page, level: StealthLevel, durationMs?: number): Promise<void>;
/**
 * Random mouse jitter to appear human
 */
export declare function mouseJitter(page: Page, durationMs?: number): Promise<void>;
/**
 * Wait for page to be fully loaded and stable
 */
export declare function waitForStableLoad(page: Page, timeout?: number): Promise<void>;
/**
 * Navigate with human-like pre-flight behavior
 */
export declare function humanNavigate(page: Page, url: string, level: StealthLevel): Promise<void>;
//# sourceMappingURL=behavioral.d.ts.map