/**
 * Debug script to test Redis connection with detailed logging
 * Run with: node test-redis-debug.js
 */

const redis = require('redis');
const config = require('./config');

async function debugRedis() {
  console.log('🔍 Redis Connection Debug\n');
  console.log('Configuration:');
  console.log(`  REDIS_URL: ${config.redis.url ? config.redis.url.replace(/:[^:@]+@/, ':****@') : 'NOT SET'}\n`);

  if (!config.redis.url) {
    console.error('❌ REDIS_URL is not set in .env file');
    process.exit(1);
  }

  let redisUrl = config.redis.url;
  const isUpstash = redisUrl.includes('upstash.io') || redisUrl.includes('upstash.com');
  const isRediss = redisUrl.startsWith('rediss://');
  
  console.log('URL Analysis:');
  console.log(`  Original URL: ${redisUrl.replace(/:[^:@]+@/, ':****@')}`);
  console.log(`  Is Upstash: ${isUpstash}`);
  console.log(`  Uses rediss://: ${isRediss}\n`);

  // Convert if needed
  if (isUpstash && redisUrl.startsWith('redis://')) {
    redisUrl = redisUrl.replace('redis://', 'rediss://');
    console.log(`  Converted to: ${redisUrl.replace(/:[^:@]+@/, ':****@')}\n`);
  }

  const clientOptions = {
    url: redisUrl
  };

  if (isUpstash || isRediss) {
    clientOptions.socket = {
      tls: true,
      rejectUnauthorized: true,
      keepAlive: true
    };
    console.log('TLS Configuration:');
    console.log('  TLS: enabled');
    console.log('  Reject Unauthorized: true');
    console.log('  Keep Alive: true\n');
  }

  console.log('Attempting connection...\n');

  const client = redis.createClient(clientOptions);

  client.on('error', (err) => {
    console.error('❌ Redis Error Event:', err.message);
    console.error('   Error Code:', err.code);
    console.error('   Error Type:', err.constructor.name);
  });

  client.on('connect', () => {
    console.log('✅ Connect event fired');
  });

  client.on('ready', () => {
    console.log('✅ Ready event fired');
  });

  client.on('end', () => {
    console.log('⚠️  End event fired (connection closed)');
  });

  client.on('reconnecting', () => {
    console.log('🔄 Reconnecting event fired');
  });

  try {
    console.log('Calling client.connect()...');
    await client.connect();
    console.log('✅ client.connect() completed\n');

    // Wait a moment
    await new Promise(resolve => setTimeout(resolve, 1000));

    console.log('Testing PING...');
    const pong = await client.ping();
    console.log(`✅ PING successful: ${pong}\n`);

    console.log('Testing SET...');
    await client.set('debug_test', 'success');
    console.log('✅ SET successful\n');

    console.log('Testing GET...');
    const value = await client.get('debug_test');
    console.log(`✅ GET successful: ${value}\n`);

    console.log('Cleaning up...');
    await client.del('debug_test');
    console.log('✅ Cleanup complete\n');

    console.log('✅ All tests passed! Redis connection is working.\n');
    await client.quit();
    process.exit(0);

  } catch (error) {
    console.error('\n❌ Connection failed:');
    console.error('   Message:', error.message);
    console.error('   Type:', error.constructor.name);
    if (error.code) {
      console.error('   Code:', error.code);
    }
    if (error.stack) {
      console.error('\n   Stack trace:');
      console.error(error.stack);
    }
    
    console.error('\n💡 Troubleshooting tips:');
    console.error('   1. Verify your Upstash Redis URL is correct');
    console.error('   2. Check that your Upstash database is active');
    console.error('   3. Ensure the URL format is: redis://default:<password>@<host>:<port>');
    console.error('   4. Try using rediss:// instead of redis:// in your URL');
    console.error('   5. Check your network/firewall settings\n');
    
    try {
      await client.quit();
    } catch (e) {
      // Ignore
    }
    process.exit(1);
  }
}

debugRedis();
