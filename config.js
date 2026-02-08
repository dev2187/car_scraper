require('dotenv').config();

module.exports = {
  postalCode: process.env.POSTAL_CODE || 'K1A0A6',
  province: process.env.PROVINCE || 'on', // Province code (on=Ontario, bc=British Columbia, etc.)
  city: process.env.CITY || 'richmond%20hill', // City name (URL encoded, e.g., "richmond%20hill" for "richmond hill")
  telegram: {
    botToken: process.env.TELEGRAM_BOT_TOKEN,
    chatId: process.env.TELEGRAM_CHAT_ID
  },
  redis: {
    // Upstash Redis URL format: redis://default:<password>@<host>:<port>
    // Get your URL from https://console.upstash.com/
    url: process.env.REDIS_URL || 'redis://localhost:6379'
  },
  search: {
    make: process.env.SEARCH_MAKE || 'Tesla',
    models: (process.env.SEARCH_MODELS || 'Model S,Model X').split(',').map(m => m.trim())
  }
};
