# Real Estate Data API - Self-Healing Property Scraper
# Optimized for Zillow, Redfin, and MLS extraction

FROM apify/actor-node-playwright-chrome:20

# Copy package files
COPY package*.json ./

# Install dependencies
RUN npm install --omit=dev --omit=optional \
    && npm cache clean --force

# Copy build files
COPY dist ./dist

# Set environment
ENV NODE_ENV=production

# Run the actor
CMD ["npm", "start"]
