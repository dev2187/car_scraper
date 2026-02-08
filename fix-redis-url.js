/**
 * Helper script to validate and fix Upstash Redis URL format
 * Run with: node fix-redis-url.js
 */

const config = require('./config');

function validateAndFixRedisUrl() {
  console.log('🔍 Validating Redis URL...\n');
  
  if (!config.redis.url) {
    console.error('❌ REDIS_URL is not set in .env file');
    console.log('\n💡 Add REDIS_URL to your .env file');
    return;
  }

  const url = config.redis.url;
  console.log('Current REDIS_URL:', url.replace(/:[^:@]+@/, ':****@'));
  console.log('');

  // Parse the URL
  try {
    // Check if it's a valid Redis URL format
    if (!url.startsWith('redis://') && !url.startsWith('rediss://')) {
      console.error('❌ Invalid URL format. Must start with redis:// or rediss://');
      console.log('\n💡 Upstash Redis URL format: redis://default:<password>@<host>:<port>');
      return;
    }

    // Extract components
    const urlMatch = url.match(/^(rediss?):\/\/([^:]+):([^@]+)@([^:]+):(\d+)$/);
    
    if (!urlMatch) {
      console.error('❌ URL format is incorrect');
      console.log('\n💡 Expected format: redis://default:<password>@<host>:<port>');
      console.log('   Example: redis://default:AbC123XyZ@usw1-example-12345.upstash.io:6379');
      return;
    }

    const [, protocol, username, password, host, port] = urlMatch;

    console.log('✅ URL format is valid');
    console.log('   Protocol:', protocol);
    console.log('   Username:', username);
    console.log('   Password:', '****' + password.slice(-4)); // Show last 4 chars
    console.log('   Host:', host);
    console.log('   Port:', port);
    console.log('');

    // Check if it's Upstash
    const isUpstash = host.includes('upstash.io') || host.includes('upstash.com');
    
    if (isUpstash) {
      console.log('✅ Detected Upstash Redis');
      
      // Check username
      if (username !== 'default') {
        console.log('⚠️  Warning: Username is not "default"');
        console.log('   Upstash typically uses "default" as username');
        console.log('   If your Upstash console shows a different username, that\'s fine');
      } else {
        console.log('✅ Username is "default" (correct for Upstash)');
      }

      // Check protocol
      if (protocol === 'redis://') {
        console.log('⚠️  Using redis:// protocol');
        console.log('   The code will automatically convert to rediss:// for TLS');
      } else {
        console.log('✅ Using rediss:// protocol (TLS enabled)');
      }
    } else {
      console.log('ℹ️  Not detected as Upstash (might be local Redis)');
    }

    console.log('\n💡 If you\'re getting WRONGPASS error:');
    console.log('   1. Go to https://console.upstash.com/');
    console.log('   2. Select your database');
    console.log('   3. Click on "Redis" tab');
    console.log('   4. Copy the "Redis URL" exactly as shown');
    console.log('   5. Make sure there are no extra spaces');
    console.log('   6. If password has special characters, it should be URL-encoded');
    console.log('   7. Verify the database is "Active" (not paused)');

  } catch (error) {
    console.error('❌ Error parsing URL:', error.message);
  }
}

validateAndFixRedisUrl();
