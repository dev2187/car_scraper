const TelegramBot = require('node-telegram-bot-api');
const config = require('./config');

class TelegramNotifier {
  constructor() {
    if (!config.telegram.botToken) {
      console.warn('Telegram bot token not configured. Notifications will be disabled.');
      this.bot = null;
      return;
    }

    this.bot = new TelegramBot(config.telegram.botToken, { polling: false });
    this.chatId = config.telegram.chatId;
  }

  async sendNotification(message) {
    if (!this.bot || !this.chatId) {
      console.log('Telegram not configured. Message:', message);
      return false;
    }

    try {
      await this.bot.sendMessage(this.chatId, message, {
        parse_mode: 'HTML',
        disable_web_page_preview: false
      });
      return true;
    } catch (error) {
      console.error('Error sending Telegram notification:', error.message);
      return false;
    }
  }

  formatListingMessage(listing) {
    const message = `
🚗 <b>New Listing Found!</b>

<b>Title:</b> ${this.escapeHtml(listing.title)}
<b>Price:</b> ${this.escapeHtml(listing.price || 'N/A')}
${listing.details ? `<b>Details:</b> ${this.escapeHtml(listing.details.substring(0, 100))}` : ''}

<a href="${listing.link}">View Listing</a>
    `.trim();

    return message;
  }

  formatNewListingsMessage(newListings) {
    if (newListings.length === 0) {
      return null;
    }

    let message = `🔔 <b>Found ${newListings.length} new listing(s)!</b>\n\n`;

    newListings.forEach((listing, index) => {
      message += `${index + 1}. <b>${this.escapeHtml(listing.title)}</b>\n`;
      message += `   Price: ${this.escapeHtml(listing.price || 'N/A')}\n`;
      message += `   <a href="${listing.link}">View</a>\n\n`;
    });

    return message;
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

  async sendNewListings(newListings) {
    if (newListings.length === 0) {
      return;
    }

    // Send individual messages for each listing (better formatting)
    for (const listing of newListings) {
      const message = this.formatListingMessage(listing);
      await this.sendNotification(message);
      // Small delay to avoid rate limiting
      await new Promise(resolve => setTimeout(resolve, 500));
    }
  }
}

module.exports = TelegramNotifier;
