# Real Estate Data API - Apify Store Publication Guide

## Publication Settings

### Actor Name
```
Real Estate Data API
```

### Short Description (300 chars max)
```
Extract Zillow & Redfin property data without API restrictions. Get listings, Zestimates, rental estimates & market data. AI self-healing adapts when sites change. PerimeterX bypass included. Perfect for PropTech, investors & AI agents.
```

### Categories (Select up to 3)
1. **Data** (Primary)
2. **Marketing** 
3. **Developer Tools**

### Tags (Add all of these)
- real-estate
- zillow
- property-data
- zestimate
- redfin
- mls
- property-valuation
- real-estate-api
- zillow-alternative
- scraper
- proptech

---

## Monetization Strategy

### Recommended: Pay-Per-Result Model

Based on Apify's pricing model and competitor analysis:

| Tier | Price | What's Included |
|------|-------|-----------------|
| **Free Trial** | $0 | 10 properties/day, basic fields only |
| **Starter** | $0.02/property | Full data, Zestimate included |
| **Pro** | $0.015/property | Bulk discounts, priority support |
| **Enterprise** | Custom | Dedicated proxies, SLA, webhook support |

### Why This Works:
1. **Low barrier to entry** - Users can try before buying
2. **Scales with usage** - Heavy users pay more
3. **Competitive** - Zillow API alternatives charge $0.05-0.10/property
4. **Profitable** - Your costs: ~$0.005/property (ScraperAPI + compute)

### Apify Pricing Configuration

In the **Publication** → **Set up monetization** section:

**Actor Start Event:**
```
Event name: apify-actor-start
Title: Actor Start
Description: Charged when the Actor starts running
Price: $0.005
☑️ One-time event: CHECKED
```

**Result Event (THIS IS THE MAIN ONE):**
```
Event name: apify-default-dataset-item
Title: Property Extracted
Description: Single property extracted from Zillow/Redfin
Price: $0.02
☐ One-time event: UNCHECKED (charged per property)
```

**DELETE the "some-event" row** - click the trash icon

This gives you:
- $0.005 startup fee per run
- $0.02 per property extracted
- ~75% profit margin (your cost ~$0.005/property)
- Competitive with market ($0.05-0.10 elsewhere)

---

## Long Description (for README/Information tab)

Copy this to the "Information" tab on Apify:

```markdown
# Real Estate Data API

**The best Zillow API alternative.** Extract property listings, valuations, and market data from Zillow and Redfin without API restrictions or manual approval.

## Why Use This Actor?

### vs. Zillow's Official API
- ✅ No approval process (Zillow takes weeks)
- ✅ No rate limits (we handle pacing)
- ✅ Full Zestimate access
- ✅ Multi-source aggregation

### vs. Other Scrapers
- ✅ **PerimeterX bypass** - Works where others fail
- ✅ **Self-healing** - Adapts when sites change
- ✅ **Structured JSON** - Clean, consistent output
- ✅ **Actively maintained** - Regular updates

## What You Get

| Data Point | Zillow | Redfin |
|------------|--------|--------|
| List Price | ✅ | ✅ |
| Zestimate | ✅ | - |
| Redfin Estimate | - | ✅ |
| Beds/Baths/SqFt | ✅ | ✅ |
| Year Built | ✅ | ✅ |
| Price History | ✅ | ✅ |
| Photos | ✅ | ✅ |

## Quick Start

\`\`\`json
{
  "searchType": "location",
  "location": "Denver, CO",
  "sources": ["zillow"],
  "maxResults": 50,
  "scraperApiKey": "YOUR_KEY"
}
\`\`\`

## Use Cases

1. **Real Estate Investors** - Find undervalued properties
2. **PropTech Developers** - Feed ML models with property data
3. **AI Agents** - Structured data for automated analysis
4. **Market Research** - Track inventory and pricing trends

## Requirements

- **ScraperAPI Key** (recommended) - Get 5000 free requests at scraperapi.com
- OR Apify Residential Proxies

## Support

- Email: jason@jasonpellerin.com
- Website: jasonpellerinfreelance.com
```

---

## Icon Image

Create a 256x256 PNG with:
- House emoji 🏠 or home icon
- Green/blue gradient background (#10b981 to #3b82f6)
- Modern, clean design

Or use this simple SVG converted to PNG:

```svg
<svg width="256" height="256" viewBox="0 0 256 256" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="grad" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" style="stop-color:#10b981"/>
      <stop offset="100%" style="stop-color:#3b82f6"/>
    </linearGradient>
  </defs>
  <rect width="256" height="256" rx="48" fill="url(#grad)"/>
  <text x="128" y="160" font-size="120" text-anchor="middle" fill="white">🏠</text>
</svg>
```

---

## Pre-Publication Checklist

- [ ] Upload icon image (256x256 PNG)
- [ ] Fill in short description (300 chars)
- [ ] Select categories (Data, Marketing, Developer Tools)
- [ ] Add all tags
- [ ] Set pricing (Pay per result: $20/1000)
- [ ] Enable free tier (50 results/month)
- [ ] Add long description to Information tab
- [ ] Test actor one more time
- [ ] Click "Publish on Store"

---

## Post-Publication Marketing

1. **Apify Blog** - Submit for "Actor of the Week" feature
2. **Product Hunt** - Launch as "Zillow API Alternative"
3. **Reddit** - Post in r/realestateinvesting, r/proptech
4. **LinkedIn** - Share with Denver tech community
5. **Your Website** - Add live demo embed

---

## Revenue Projections

Based on similar actors:

| Month | Users | Properties/User | Revenue |
|-------|-------|-----------------|---------|
| 1 | 20 | 500 | $200 |
| 3 | 100 | 1000 | $2,000 |
| 6 | 300 | 2000 | $12,000 |
| 12 | 500 | 3000 | $30,000 |

**Conservative estimate: $2,000-5,000/month within 6 months**
