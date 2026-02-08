/**
 * Test script to verify Redis and Telegram connections
 * Run with: node test-connection.js
 */

const RedisClient = require('./redisClient');
const TelegramNotifier = require('./telegramNotifier');
const config = require('./config');

async function testConnections() {
  console.log('🧪 Testing connections...\n');

  // Test Redis
  console.log('1. Testing Redis connection...');
  const redis = new RedisClient();
  
  try {
    const redisConnected = await redis.connect();
    
    if (redisConnected) {
      console.log('   ✅ Redis connected successfully');
      
      // Wait a bit for connection to stabilize
      await new Promise(resolve => setTimeout(resolve, 500));
      
      // Test write/read
      try {
        await redis.client.set('test_key', 'test_value');
        const value = await redis.client.get('test_key');
        if (value === 'test_value') {
          console.log('   ✅ Redis read/write test passed');
          await redis.client.del('test_key');
        } else {
          console.log('   ⚠️  Redis read/write test failed: value mismatch');
        }
      } catch (error) {
        console.log('   ⚠️  Redis read/write test failed:', error.message);
        if (error.stack) {
          console.log('   Stack:', error.stack);
        }
      }
    } else {
      console.log('   ❌ Redis connection failed');
    }
  } catch (error) {
    console.log('   ❌ Redis connection error:', error.message);
    if (error.stack) {
      console.log('   Stack:', error.stack);
    }
  } finally {
    await redis.disconnect();
    console.log('');
  }

  // Test Telegram
  console.log('2. Testing Telegram connection...');
  const notifier = new TelegramNotifier();
  
  if (notifier.bot && config.telegram.chatId) {
    try {
      await notifier.sendNotification('🧪 <b>Test Message</b>\n\nYour scraper is configured correctly!');
      console.log('   ✅ Telegram notification sent successfully');
    } catch (error) {
      console.log('   ❌ Telegram notification failed:', error.message);
    }
  } else {
    console.log('   ⚠️  Telegram not configured (check TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID)');
  }
  console.log('');

  // Display configuration
  console.log('3. Current configuration:');
  console.log(`   Postal Code: ${config.postalCode}`);
  console.log(`   Make: ${config.search.make}`);
  console.log(`   Models: ${config.search.models.join(', ')}`);
  console.log(`   Redis URL: ${config.redis.url}`);
  console.log(`   Telegram Bot Token: ${config.telegram.botToken ? '✅ Set' : '❌ Not set'}`);
  console.log(`   Telegram Chat ID: ${config.telegram.chatId ? '✅ Set' : '❌ Not set'}`);
  console.log('');

  console.log('✅ Test completed!');
}

testConnections().catch(console.error);
