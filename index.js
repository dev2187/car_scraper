const AutotraderScraper = require('./scraper');
const RedisClient = require('./redisClient');
const TelegramNotifier = require('./telegramNotifier');
const config = require('./config');

class AutoCarScraper {
  constructor() {
    this.scraper = new AutotraderScraper(
      config.postalCode,
      config.search.make,
      config.search.models,
      config.province,
      config.city
    );
    this.redis = new RedisClient();
    this.notifier = new TelegramNotifier();
  }

  async run() {
    console.log('🚀 Starting AutoTrader scraper...');
    console.log(`📍 Postal Code: ${config.postalCode}`);
    console.log(`🔍 Searching for: ${config.search.make} ${config.search.models.join(', ')}`);

    try {
      // Connect to Redis
      const redisConnected = await this.redis.connect();
      if (!redisConnected) {
        console.warn('⚠️  Redis not connected. Continuing without persistence...');
      }

      // Scrape current listings (grouped by model)
      console.log('🔎 Scraping Autotrader.ca...');
      const allResults = await this.scraper.scrape();
      console.log(`📊 Total results scraped: ${allResults.length}`);
      
      // Debug: Show breakdown by model field
      const resultsByModel = {};
      allResults.forEach(result => {
        const model = result.model || 'UNKNOWN';
        resultsByModel[model] = (resultsByModel[model] || 0) + 1;
      });
      console.log('📊 Results breakdown by model field:');
      Object.entries(resultsByModel).forEach(([model, count]) => {
        console.log(`   ${model}: ${count} listings`);
      });
      
      // Process each model separately
      let allNewListings = [];
      
      for (const model of config.search.models) {
        console.log(`\n📦 Processing ${config.search.make} ${model}...`);
        
        // Filter results for this model - prioritize model field, fallback to title check
        const modelResults = allResults.filter(result => {
          // First check if model field matches exactly
          if (result.model === model) {
            return true;
          }
          // Fallback: check if title contains the model name (case-insensitive)
          // Be specific: look for "model s" or "model x" (with space) to avoid false matches
          const titleLower = (result.title || '').toLowerCase();
          const modelLower = model.toLowerCase();
          // Match the full model name (e.g., "model s" or "model x")
          const modelPattern = modelLower.replace(/\s+/g, '\\s+'); // Handle spaces
          const regex = new RegExp(`\\b${modelPattern}\\b`, 'i');
          return regex.test(titleLower);
        });
        
        console.log(`   Found ${modelResults.length} listings for ${model}`);
        console.log(`   Total results scraped: ${allResults.length}`);
        
        // Debug: Show how many results have model field set
        const withModelField = allResults.filter(r => r.model === model).length;
        console.log(`   Results with model="${model}": ${withModelField}`);

        if (modelResults.length === 0) {
          console.log(`   ⚠️  No listings found for ${model}`);
          continue;
        }

        // Get previous results for this specific model
        const previousResults = await this.redis.getPreviousResults(model);
        console.log(`   📊 Previous results for ${model}: ${previousResults.length}`);

        // Show sample of scraped data
        if (modelResults.length > 0) {
          console.log(`   📋 Sample listing for ${model}:`);
          const sample = modelResults[0];
          console.log(`      Title: ${sample.title}`);
          console.log(`      Price: ${sample.price}`);
          console.log(`      Link: ${sample.link}`);
          console.log(`      ID: ${sample.id}`);
          console.log(`      Model field: ${sample.model || 'NOT SET'}`);
        } else {
          // Debug: Show what we got instead
          console.log(`   🔍 Debug: Checking why no results for ${model}...`);
          const sampleResults = allResults.slice(0, 3);
          sampleResults.forEach((r, idx) => {
            console.log(`      Sample ${idx + 1}: model="${r.model || 'NOT SET'}", title="${r.title?.substring(0, 50)}"`);
          });
        }

        // Compare results to find new listings for this model
        const newListings = this.findNewListings(previousResults, modelResults, model);
        
        if (newListings.length > 0) {
          console.log(`   🎉 Found ${newListings.length} new listing(s) for ${model}!`);
          newListings.forEach((listing, idx) => {
            console.log(`      ${idx + 1}. ${listing.title} - ${listing.price}`);
          });
          
          allNewListings.push(...newListings);
        } else {
          if (previousResults.length > 0) {
            console.log(`   ✅ No new listings found for ${model} - all listings are already known`);
          } else {
            console.log(`   ℹ️  First run for ${model} - saving ${modelResults.length} listings to Redis`);
          }
        }

        // Save current results for this model as previous for next run
        await this.redis.saveResults(modelResults, model);
        console.log(`   💾 Saved ${modelResults.length} ${model} listings to Redis (key: previous_results_${model.toLowerCase().replace(/\s+/g, '_')})`);
      }

      // Send notifications for all new listings
      if (allNewListings.length > 0) {
        console.log(`\n🎉 Total new listings found: ${allNewListings.length}`);
        await this.notifier.sendNewListings(allNewListings);
        console.log('📱 Notifications sent to Telegram');
      } else {
        console.log('\n✅ No new listings found across all models');
      }

      // Update last check time
      if (allResults.length > 0 && this.redis.connected && this.redis.client) {
        await this.redis.client.set('last_check', new Date().toISOString());
        console.log(`⏰ Last check time updated`);
      }

    } catch (error) {
      console.error('❌ Error during scraping:', error);
      
      // Send error notification
      await this.notifier.sendNotification(
        `❌ <b>Scraper Error</b>\n\n${this.escapeHtml(error.message)}`
      );
      
      throw error;
    } finally {
      // Disconnect from Redis
      await this.redis.disconnect();
      console.log('👋 Scraper finished');
    }
  }

  findNewListings(previousResults, currentResults, model) {
    if (previousResults.length === 0) {
      // First run for this model - all results are "new" but we won't notify on first run
      return [];
    }

    // Create a Set of previous listing IDs for quick lookup
    const previousIds = new Set(previousResults.map(r => r.id));
    const previousLinks = new Set(previousResults.map(r => r.link).filter(Boolean));

    // Find listings that don't exist in previous results
    // Check by both ID and link (in case ID format changed)
    const newListings = currentResults.filter(result => {
      const isNewById = !previousIds.has(result.id);
      const isNewByLink = result.link && !previousLinks.has(result.link);
      
      // Consider it new if either ID or link is new
      return isNewById && (result.link ? isNewByLink : true);
    });

    if (newListings.length > 0) {
      console.log(`   📊 Comparison results for ${model}:`);
      console.log(`      Previous listings: ${previousResults.length}`);
      console.log(`      Current listings: ${currentResults.length}`);
      console.log(`      New listings: ${newListings.length}`);
    }

    return newListings;
  }

  escapeHtml(text) {
    if (!text) return '';
    return text
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }
}

// Run the scraper
if (require.main === module) {
  const scraper = new AutoCarScraper();
  scraper.run()
    .then(() => {
      console.log('✅ Scraper completed successfully');
      process.exit(0);
    })
    .catch((error) => {
      console.error('❌ Scraper failed:', error);
      process.exit(1);
    });
}

module.exports = AutoCarScraper;
