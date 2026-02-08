# Testing Guide

This guide will help you test all components of the AutoTrader scraper.

## Prerequisites

1. **Install dependencies:**
   ```bash
   npm install
   ```

2. **Create `.env` file:**
   ```bash
   # Copy from env.example.txt and fill in your values
   cp env.example.txt .env
   ```

## Step 1: Test Connections

Test Redis and Telegram connections before running the full scraper:

```bash
npm test
```

Or directly:
```bash
node test-connection.js
```

This will:
- ✅ Test Redis connection and read/write operations
- ✅ Test Telegram bot and send a test message
- ✅ Display your current configuration

**Expected output:**
```
🧪 Testing connections...

1. Testing Redis connection...
   ✅ Redis connected successfully
   ✅ Redis read/write test passed

2. Testing Telegram connection...
   ✅ Telegram notification sent successfully

3. Current configuration:
   Postal Code: K1A0A6
   Make: Tesla
   Models: Model S, Model X
   Redis URL: redis://...
   Telegram Bot Token: ✅ Set
   Telegram Chat ID: ✅ Set

✅ Test completed!
```

## Step 2: Test the Scraper (Dry Run)

Test the scraper without sending notifications:

```bash
node test-scraper.js
```

This will:
- Run the scraper and fetch listings
- Display found listings
- **NOT** send Telegram notifications
- **NOT** save to Redis (optional)

## Step 3: Full Test Run

Run the complete scraper:

```bash
npm start
```

Or:
```bash
node index.js
```

**First run:**
- Scrapes listings
- Saves to Redis
- **Does NOT send notifications** (to avoid spam)

**Subsequent runs:**
- Scrapes listings
- Compares with previous results
- Sends Telegram notifications for new listings
- Updates Redis with current results

## Troubleshooting Tests

### Redis Connection Fails

**Error:** `Redis connection failed`

**Solutions:**
1. Verify your Upstash Redis URL is correct
2. Check the URL format: `redis://default:<password>@<host>:<port>`
3. Ensure your Upstash database is active
4. For local testing, make sure Redis is running:
   ```bash
   docker run -d -p 6379:6379 redis:latest
   ```

### Telegram Test Fails

**Error:** `Telegram notification failed`

**Solutions:**
1. Verify `TELEGRAM_BOT_TOKEN` is correct
2. Verify `TELEGRAM_CHAT_ID` is correct
3. Make sure you've sent at least one message to your bot
4. Get your chat ID:
   - Send a message to your bot
   - Visit: `https://api.telegram.org/bot<YOUR_BOT_TOKEN>/getUpdates`
   - Find `chat.id` in the response

### Scraper Finds No Listings

**Possible causes:**
1. No listings match your criteria (postal code, make, model)
2. Autotrader.ca structure changed (selectors need updating)
3. Network/connectivity issues
4. Website blocking the scraper

**Debug steps:**
1. Manually visit the Autotrader.ca search URL
2. Check if listings appear in browser
3. Verify postal code is correct
4. Try a different postal code to test

## Testing Checklist

- [ ] Dependencies installed (`npm install`)
- [ ] `.env` file created with all required variables
- [ ] Redis connection test passes (`npm test`)
- [ ] Telegram test message received
- [ ] Scraper runs without errors (`npm start`)
- [ ] Listings are found and displayed
- [ ] Redis stores results correctly
- [ ] Second run detects new listings (if any)
- [ ] Telegram notifications work for new listings

## Manual Testing

### Test Redis Manually

```bash
node -e "
const RedisClient = require('./redisClient');
const redis = new RedisClient();
(async () => {
  await redis.connect();
  await redis.client.set('test', 'value');
  const val = await redis.client.get('test');
  console.log('Value:', val);
  await redis.disconnect();
})();
"
```

### Test Telegram Manually

```bash
node -e "
const TelegramNotifier = require('./telegramNotifier');
const notifier = new TelegramNotifier();
notifier.sendNotification('Test message').then(() => console.log('Sent!'));
"
```

### Test Scraper Only

```bash
node -e "
const AutotraderScraper = require('./scraper');
const scraper = new AutotraderScraper('K1A0A6', 'Tesla', ['Model S']);
scraper.scrape().then(results => {
  console.log('Found', results.length, 'listings');
  console.log(JSON.stringify(results, null, 2));
});
"
```
