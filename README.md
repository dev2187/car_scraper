# AutoTrader.ca Tesla Scraper

An automation system that monitors Autotrader.ca for Tesla Model S and Model X listings and sends Telegram notifications when new listings appear.

## Tech Stack

- **Node.js** - Runtime environment
- **Puppeteer** - Web scraping
- **Upstash Redis** - Serverless Redis for data persistence
- **Telegram Bot API** - Notifications
- **Render Cron Job** - Scheduled execution

## Features

- 🔍 Searches Autotrader.ca for Tesla Model S and Model X
- 📍 Location-based search using postal code
- 🔔 Telegram notifications for new listings
- 💾 Redis storage to track previous results
- ⏰ Cron job support for automated runs

## Setup

### 1. Install Dependencies

```bash
npm install
```

### 2. Configure Environment Variables

Create a `.env` file in the root directory:

```env
# Postal code for location-based search
POSTAL_CODE=L4C 6S4

# Province and City for Autotrader.ca URL
# Province code: on (Ontario), bc (British Columbia), ab (Alberta), etc.
PROVINCE=on
# City name (URL encoded, e.g., "richmond%20hill" for "richmond hill")
CITY=richmond%20hill

# Telegram Bot Configuration
TELEGRAM_BOT_TOKEN=your_telegram_bot_token_here
TELEGRAM_CHAT_ID=your_chat_id_here

# Redis Configuration (Upstash Redis)
REDIS_URL=redis://default:your_password@your_host:your_port
```

### 3. Get Telegram Bot Token

1. Open Telegram and search for [@BotFather](https://t.me/botfather)
2. Send `/newbot` and follow the instructions
3. Copy the bot token to `TELEGRAM_BOT_TOKEN` in your `.env` file
4. Get your chat ID:
   - Send a message to your bot
   - Visit: `https://api.telegram.org/bot<YOUR_BOT_TOKEN>/getUpdates`
   - Find your `chat.id` in the response
   - Add it to `TELEGRAM_CHAT_ID` in your `.env` file

### 4. Set Up Upstash Redis

#### Create Upstash Redis Instance

1. Go to [Upstash Console](https://console.upstash.com/)
2. Sign up or log in
3. Click **"Create Database"**
4. Choose **"Regional"** (or Global if preferred)
5. Select a region close to you
6. Click **"Create"**
7. Once created, go to your database details
8. Click on the **"Redis"** tab (or look for "Redis URL" section)
9. Copy the **"Redis URL"** exactly as shown - it should look like:
   ```
   redis://default:YOUR_PASSWORD@YOUR_HOST:6379
   ```
   or
   ```
   rediss://default:YOUR_PASSWORD@YOUR_HOST:6379
   ```
10. **Important:** Copy the entire URL exactly, including:
    - The protocol (`redis://` or `rediss://`)
    - The username (usually `default`)
    - The password (the long string after the colon)
    - The host (ends with `.upstash.io` or `.upstash.com`)
    - The port (usually `6379`)
11. Add it to `REDIS_URL` in your `.env` file
12. **Note:** The code automatically enables TLS/SSL for Upstash connections

**Troubleshooting WRONGPASS error:**
- Make sure you copied the entire URL from Upstash console
- Verify there are no extra spaces before/after the URL
- Check that the database status is "Active" (not paused)
- If password has special characters, ensure they're properly included
- Run `npm run fix:redis` to validate your URL format

#### Local Development
```bash
# Option 1: Use Upstash Redis (recommended)
# Just use the Upstash Redis URL in your .env file

# Option 2: Use Docker for local Redis
docker run -d -p 6379:6379 redis:latest
# Then use: redis://localhost:6379
```

### 5. Test Your Setup

```bash
# Test Redis and Telegram connections
npm test

# Test the scraper (without notifications)
npm run test:scraper
```

See [TESTING.md](TESTING.md) for detailed testing instructions.

### 6. Run Locally

```bash
npm start
```

## Deploy to Render (without Docker)

Deploy as a **Cron Job** using Render’s **native Node** environment (no Docker).

### 1. Push your code to GitHub

```bash
git init
git add .
git commit -m "Initial commit"
git branch -M main
git remote add origin https://github.com/YOUR_USERNAME/YOUR_REPO.git
git push -u origin main
```

### 2. Create the Cron Job on Render

1. Go to [dashboard.render.com](https://dashboard.render.com) and sign in.
2. Click **New +** → **Cron Job**.
3. Connect your GitHub account and select the repo for this project.
4. Configure:
   - **Name:** `auto-car-scraper` (or any name)
   - **Region:** choose one (e.g. Oregon)
   - **Branch:** `main`
   - **Runtime:** **Node** (do not use Docker)
   - **Build Command:** `npm install`
   - **Start Command:** `npm start`
   - **Schedule:** `0 */6 * * *` (every 6 hours) or another [cron expression](#cron-schedule-examples)

### 3. Environment variables

In the Cron Job → **Environment** tab, add:

| Key | Value |
|-----|--------|
| `POSTAL_CODE` | Your postal code (e.g. `L4C6S4`) |
| `PROVINCE` | `on` (or your province code) |
| `CITY` | `richmond%20hill` (or your city, URL-encoded) |
| `TELEGRAM_BOT_TOKEN` | From @BotFather |
| `TELEGRAM_CHAT_ID` | Your Telegram chat ID |
| `REDIS_URL` | Your Upstash Redis URL |

Save. Render will run the job on the schedule; each run uses `npm start` (which runs `node index.js`).

### 4. (Optional) Use render.yaml

If you use **Blueprint** (render.yaml):

- In the dashboard: **New +** → **Blueprint**, connect the repo, and Render will read `render.yaml`.
- Set the env vars above in the dashboard (they are not stored in the repo). In `render.yaml` they are listed as `sync: false`.

The repo’s `render.yaml` defines a Node cron job (no Docker). Schedules and env vars can be overridden in the dashboard.

## Cron Schedule Examples

Common cron schedules:

- Every hour: `0 * * * *`
- Every 6 hours: `0 */6 * * *`
- Every 12 hours: `0 */12 * * *`
- Daily at 9 AM: `0 9 * * *`
- Twice daily (9 AM and 9 PM): `0 9,21 * * *`

## How It Works

1. **Scraping:** Uses Puppeteer to navigate Autotrader.ca and extract listing data
2. **Comparison:** Compares current results with previously stored results in Redis
3. **Notification:** Sends Telegram messages for any new listings found
4. **Storage:** Saves current results to Redis for the next comparison

## Troubleshooting

### No listings found
- Verify the postal code is correct
- Check if Autotrader.ca structure has changed (may need to update selectors)
- Ensure network connectivity

### Telegram notifications not working
- Verify `TELEGRAM_BOT_TOKEN` is correct
- Verify `TELEGRAM_CHAT_ID` is correct
- Make sure you've sent at least one message to your bot

### Redis connection issues

**Error: "WRONGPASS invalid username-password pair"**
- This means your credentials are incorrect
- **Solution:**
  1. Go to [Upstash Console](https://console.upstash.com/)
  2. Select your database
  3. Click the **"Redis"** tab
  4. Copy the **"Redis URL"** exactly as shown (don't modify it)
  5. Paste it into your `.env` file as `REDIS_URL`
  6. Make sure there are no extra spaces
  7. Verify the database is "Active" (not paused)
  8. Run `npm run fix:redis` to validate the URL format

**Error: "Socket closed unexpectedly"**
- This usually means TLS/SSL is required. The code automatically handles this for Upstash URLs
- Verify `REDIS_URL` is correct (should be your Upstash Redis URL)
- Check that your Upstash Redis instance is active in the console
- Ensure the connection string format is correct: `redis://default:<password>@<host>:<port>`
- Try using `rediss://` instead of `redis://` if issues persist (though the code should auto-detect)
- Make sure you're using the correct region endpoint from Upstash

## Notes

- The scraper won't send notifications on the first run (to avoid spam)
- Results are stored in Redis with key `previous_results`
- The scraper handles website structure changes with multiple selector strategies

## License

ISC
