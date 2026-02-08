const redis = require('redis');
const config = require('./config');

class RedisClient {
  constructor() {
    this.client = null;
    this.connected = false;
  }

  async connect() {
    try {
      let redisUrl = config.redis.url;
      
      // Check if this is an Upstash Redis URL (requires TLS)
      const isUpstash = redisUrl.includes('upstash.io') || redisUrl.includes('upstash.com');
      const isRediss = redisUrl.startsWith('rediss://');
      
      // If URL uses redis:// but is Upstash, convert to rediss://
      if (isUpstash && redisUrl.startsWith('redis://')) {
        redisUrl = redisUrl.replace('redis://', 'rediss://');
        console.log('Converted redis:// to rediss:// for Upstash');
      }
      
      // Configure client with TLS if needed
      const clientOptions = {
        url: redisUrl
      };

      // Enable TLS for Upstash or if using rediss:// protocol
      if (isUpstash || isRediss) {
        clientOptions.socket = {
          tls: true,
          rejectUnauthorized: true, // Upstash uses valid certificates
          keepAlive: true,
          reconnectStrategy: (retries) => {
            if (retries > 10) {
              console.error('Redis reconnection failed after 10 retries');
              return new Error('Too many reconnection attempts');
            }
            return Math.min(retries * 50, 1000);
          }
        };
      }

      this.client = redis.createClient(clientOptions);

      this.client.on('error', (err) => {
        console.error('Redis Client Error:', err.message);
        this.connected = false;
      });

      this.client.on('connect', () => {
        console.log('Redis Client Connected');
        this.connected = true;
      });

      this.client.on('ready', () => {
        console.log('Redis Client Ready');
        this.connected = true;
      });

      this.client.on('end', () => {
        console.log('Redis Client Connection Ended');
        this.connected = false;
      });

      this.client.on('reconnecting', () => {
        console.log('Redis Client Reconnecting...');
      });

      await this.client.connect();
      
      // Test the connection with a ping
      const pong = await this.client.ping();
      if (pong === 'PONG') {
        console.log('Redis connection verified with PING');
        return true;
      }
      
      return true;
    } catch (error) {
      console.error('Failed to connect to Redis:', error.message);
      if (error.stack) {
        console.error('Stack:', error.stack);
      }
      this.connected = false;
      return false;
    }
  }

  async disconnect() {
    if (this.client && this.connected) {
      await this.client.quit();
      this.connected = false;
    }
  }

  async getPreviousResults(model) {
    if (!this.connected || !this.client) {
      return [];
    }

    try {
      // Generate model-specific key (e.g., previous_results_model_s, previous_results_model_x)
      const modelKey = model.toLowerCase().replace(/\s+/g, '_');
      const key = `previous_results_${modelKey}`;
      const data = await this.client.get(key);
      return data ? JSON.parse(data) : [];
    } catch (error) {
      console.error(`Error getting previous results for ${model}:`, error.message);
      return [];
    }
  }

  async saveResults(results, model) {
    if (!this.connected || !this.client) {
      console.warn('Redis not connected, skipping save');
      return false;
    }

    try {
      // Generate model-specific key (e.g., previous_results_model_s, previous_results_model_x)
      const modelKey = model.toLowerCase().replace(/\s+/g, '_');
      const key = `previous_results_${modelKey}`;
      await this.client.set(key, JSON.stringify(results));
      await this.client.set('last_check', new Date().toISOString());
      return true;
    } catch (error) {
      console.error(`Error saving results for ${model}:`, error.message);
      return false;
    }
  }

  async getLastCheckTime() {
    if (!this.connected || !this.client) {
      return null;
    }

    try {
      return await this.client.get('last_check');
    } catch (error) {
      console.error('Error getting last check time:', error.message);
      return null;
    }
  }
}

module.exports = RedisClient;
