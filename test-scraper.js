/**
 * Test script to run the scraper without sending notifications
 * Useful for testing the scraping functionality
 * Run with: node test-scraper.js
 */

const AutotraderScraper = require('./scraper');
const config = require('./config');

async function testScraper() {
  console.log('🧪 Testing Autotrader Scraper...\n');
  console.log('Configuration:');
  console.log(`  Postal Code: ${config.postalCode}`);
  console.log(`  Make: ${config.search.make}`);
  console.log(`  Models: ${config.search.models.join(', ')}\n`);

  const scraper = new AutotraderScraper(
    config.postalCode,
    config.search.make,
    config.search.models,
    config.province,
    config.city
  );

  try {
    console.log('🔎 Starting scrape...\n');
    console.log('🌐 Browser will open in visible mode (headless: false)\n');
    console.log('   The browser window should appear shortly...\n');
    const startTime = Date.now();
    
    // Run scraper with headless: false to see the browser
    // keepOpen: true will keep browser open for 10 seconds after scraping
    const results = await scraper.scrape({ headless: false, keepOpen: true });
    
    const duration = ((Date.now() - startTime) / 1000).toFixed(2);
    
    console.log(`\n✅ Scrape completed in ${duration} seconds\n`);
    console.log(`📊 Found ${results.length} listing(s)\n`);

    if (results.length === 0) {
      console.log('⚠️  No listings found. Possible reasons:');
      console.log('   - No listings match your criteria');
      console.log('   - Website structure changed');
      console.log('   - Network/access issues');
      console.log('\n💡 Try manually visiting Autotrader.ca to verify listings exist.\n');
    } else {
      console.log('📋 Listing Details:\n');
      results.forEach((listing, index) => {
        console.log(`${index + 1}. ${listing.title}`);
        console.log(`   Price: ${listing.price || 'N/A'}`);
        console.log(`   Link: ${listing.link}`);
        if (listing.details) {
          console.log(`   Details: ${listing.details.substring(0, 100)}...`);
        }
        console.log('');
      });

      console.log('\n💾 Sample data structure:');
      console.log(JSON.stringify(results[0], null, 2));
    }

    console.log('\n✅ Test completed!');
    console.log('\n💡 Note: This test does NOT:');
    console.log('   - Save results to Redis');
    console.log('   - Send Telegram notifications');
    console.log('   - Compare with previous results');
    console.log('\n   Run "npm start" for full functionality.\n');

  } catch (error) {
    console.error('\n❌ Scraper test failed:', error.message);
    console.error('\nStack trace:');
    console.error(error.stack);
    process.exit(1);
  }
}

testScraper();
