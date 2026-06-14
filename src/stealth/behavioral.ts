/**
 * Behavioral Simulation
 * Human-like interactions to evade bot detection
 */

import type { Page } from 'playwright';
import { STEALTH_CONFIGS, type StealthLevel } from '../utils/types.js';

/**
 * Random delay between min and max milliseconds
 */
export function randomDelay(min: number, max: number): Promise<void> {
  const delay = Math.floor(Math.random() * (max - min + 1)) + min;
  return new Promise(resolve => setTimeout(resolve, delay));
}

/**
 * Wait with human-like variation based on stealth level
 */
export async function humanWait(level: StealthLevel): Promise<void> {
  const config = STEALTH_CONFIGS[level];
  await randomDelay(config.minDelay, config.maxDelay);
}

/**
 * Type text like a human with variable speed
 */
export async function humanType(
  page: Page,
  selector: string,
  text: string,
  level: StealthLevel
): Promise<void> {
  const config = STEALTH_CONFIGS[level];
  const element = await page.$(selector);
  if (!element) throw new Error(`Element not found: ${selector}`);
  
  // Click to focus
  await element.click();
  await randomDelay(100, 300);
  
  // Type character by character
  for (const char of text) {
    await element.type(char, { delay: config.typingDelay + Math.random() * 30 });
    
    // Occasional pause (like thinking)
    if (Math.random() < 0.1) {
      await randomDelay(200, 500);
    }
  }
}

/**
 * Scroll naturally through the page
 */
export async function humanScroll(
  page: Page,
  distance: number,
  level: StealthLevel
): Promise<void> {
  const config = STEALTH_CONFIGS[level];
  
  // Scroll in chunks with variable speed
  let scrolled = 0;
  const direction = distance > 0 ? 1 : -1;
  const totalDistance = Math.abs(distance);
  
  while (scrolled < totalDistance) {
    // Variable chunk size (50-150px)
    const chunk = Math.min(
      50 + Math.floor(Math.random() * 100),
      totalDistance - scrolled
    ) * direction;
    
    await page.evaluate((y) => window.scrollBy(0, y), chunk);
    scrolled += Math.abs(chunk);
    
    // Wait between scroll actions
    await randomDelay(config.scrollDelay / 2, config.scrollDelay * 2);
  }
}

/**
 * Move mouse naturally to an element
 */
export async function humanMouseMove(
  page: Page,
  selector: string
): Promise<void> {
  const element = await page.$(selector);
  if (!element) return;
  
  const box = await element.boundingBox();
  if (!box) return;
  
  // Calculate target with some randomness within the element
  const targetX = box.x + box.width * (0.3 + Math.random() * 0.4);
  const targetY = box.y + box.height * (0.3 + Math.random() * 0.4);
  
  // Move in steps for natural motion
  const steps = 10 + Math.floor(Math.random() * 10);
  
  // Get current mouse position (estimate from viewport center if unknown)
  const viewport = page.viewportSize();
  let currentX = viewport ? viewport.width / 2 : 500;
  let currentY = viewport ? viewport.height / 2 : 300;
  
  for (let i = 0; i < steps; i++) {
    // Bezier-like curve motion
    const progress = i / steps;
    const easeProgress = 1 - Math.pow(1 - progress, 3); // Ease out cubic
    
    const x = currentX + (targetX - currentX) * easeProgress + (Math.random() - 0.5) * 3;
    const y = currentY + (targetY - currentY) * easeProgress + (Math.random() - 0.5) * 3;
    
    await page.mouse.move(x, y);
    await randomDelay(5, 20);
  }
}

/**
 * Click with human-like behavior
 */
export async function humanClick(
  page: Page,
  selector: string,
  level: StealthLevel
): Promise<void> {
  // Move to element first
  await humanMouseMove(page, selector);
  await randomDelay(50, 150);
  
  // Click with slight delay
  const element = await page.$(selector);
  if (!element) throw new Error(`Element not found: ${selector}`);
  
  await element.click({ delay: 50 + Math.random() * 50 });
  await humanWait(level);
}

/**
 * Simulate reading a page (scroll and pause)
 */
export async function simulateReading(
  page: Page,
  level: StealthLevel,
  durationMs: number = 5000
): Promise<void> {
  const startTime = Date.now();
  
  while (Date.now() - startTime < durationMs) {
    // Scroll down a bit
    await humanScroll(page, 200 + Math.random() * 300, level);
    
    // Pause to "read"
    await randomDelay(1000, 3000);
    
    // Occasionally scroll back up
    if (Math.random() < 0.2) {
      await humanScroll(page, -(100 + Math.random() * 200), level);
      await randomDelay(500, 1500);
    }
  }
}

/**
 * Random mouse jitter to appear human
 */
export async function mouseJitter(page: Page, durationMs: number = 2000): Promise<void> {
  const startTime = Date.now();
  const viewport = page.viewportSize();
  
  if (!viewport) return;
  
  let x = viewport.width / 2;
  let y = viewport.height / 2;
  
  while (Date.now() - startTime < durationMs) {
    // Small random movements
    x += (Math.random() - 0.5) * 50;
    y += (Math.random() - 0.5) * 50;
    
    // Keep in bounds
    x = Math.max(50, Math.min(viewport.width - 50, x));
    y = Math.max(50, Math.min(viewport.height - 50, y));
    
    await page.mouse.move(x, y);
    await randomDelay(100, 300);
  }
}

/**
 * Wait for page to be fully loaded and stable
 */
export async function waitForStableLoad(
  page: Page,
  timeout: number = 30000
): Promise<void> {
  try {
    // Wait for network idle
    await page.waitForLoadState('networkidle', { timeout });
  } catch {
    // Timeout is okay, continue
  }
  
  // Additional stability check
  await randomDelay(500, 1500);
  
  // Wait for any lazy-loaded content
  try {
    await page.waitForFunction(
      () => document.readyState === 'complete',
      { timeout: 5000 }
    );
  } catch {
    // Continue anyway
  }
}

/**
 * Navigate with human-like pre-flight behavior
 */
export async function humanNavigate(
  page: Page,
  url: string,
  level: StealthLevel
): Promise<void> {
  // Small delay before navigation (like hovering over link)
  await randomDelay(100, 500);
  
  // Navigate
  await page.goto(url, { 
    waitUntil: 'domcontentloaded',
    timeout: 60000 
  });
  
  // Wait for stable load
  await waitForStableLoad(page);
  
  // Brief pause after load
  await humanWait(level);
  
  // Some mouse movement to appear active
  await mouseJitter(page, 1000);
}
