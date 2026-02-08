const puppeteer = require('puppeteer-extra');
const StealthPlugin = require('puppeteer-extra-plugin-stealth');

puppeteer.use(StealthPlugin());

class AutotraderScraper {
  constructor(postalCode, make, models, province = 'on', city = 'richmond%20hill') {
    this.postalCode = postalCode;
    this.make = make;
    this.models = models;
    this.province = province;
    this.city = city;
  }

  async scrape(options = {}) {
    const isHeadless = options.headless !== undefined ? options.headless : true;
    const keepOpen = options.keepOpen || false;
    
    console.log(`🌐 Launching browser (headless: ${isHeadless})...`);
    
    const launchOptions = {
      headless: isHeadless ? 'new' : false,
      args: [
        '--no-sandbox',
        '--disable-setuid-sandbox',
        '--disable-dev-shm-usage',
        '--disable-blink-features=AutomationControlled',
        '--disable-features=IsolateOrigins,site-per-process',
        '--window-size=1920,1080',
        '--single-process',   // helps on constrained envs (e.g. Render)
        '--no-zygote',
        '--disable-gpu',
        '--disable-software-rasterizer'
      ]
    };
    if (process.env.PUPPETEER_EXECUTABLE_PATH) {
      launchOptions.executablePath = process.env.PUPPETEER_EXECUTABLE_PATH;
    }

    if (!isHeadless) {
      launchOptions.args.push('--start-maximized');
      launchOptions.defaultViewport = null;
    }

    const browser = await puppeteer.launch(launchOptions);
    
    if (!isHeadless) {
      console.log('✅ Browser opened in visible mode - you should see it now!');
    }

    try {
      const page = await browser.newPage();

      await page.setViewport({ width: 1920, height: 1080 });
      await page.setUserAgent('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36');
      await page.setExtraHTTPHeaders({
        'Accept-Language': 'en-CA,en;q=0.9'
      });
      await page.setGeolocation({ latitude: 43.6532, longitude: -79.3832 }); // Toronto area
      await page.evaluateOnNewDocument(() => {
        Object.defineProperty(navigator, 'webdriver', { get: () => undefined });
      });

      const results = [];

      // Search for each model
      for (const model of this.models) {
        console.log(`Searching for ${this.make} ${model}...`);
        
        const modelResults = await this.searchModel(page, model);
        
        // Add model information to each result
        const resultsWithModel = modelResults.map(result => ({
          ...result,
          model: model // Add model name to each result
        }));
        
        results.push(...resultsWithModel);
      }

      return results;
    } finally {
      // If browser is visible, keep it open a bit longer for user to see
      if (!isHeadless && keepOpen) {
        console.log('\n⏳ Keeping browser open for 10 seconds so you can see the results...');
        await new Promise(resolve => setTimeout(resolve, 10000));
      }
      await browser.close();
      if (!isHeadless) {
        console.log('✅ Browser closed');
      }
    }
  }

  async searchModel(page, model) {
    try {
      // Build the search URL for autotrader.ca
      const searchUrl = this.buildSearchUrl(model);
      console.log(`Navigating to: ${searchUrl}`);
      console.log(`Full URL: ${searchUrl}`);
      
      await page.goto(searchUrl, { 
        waitUntil: 'domcontentloaded', // Changed from networkidle2 to domcontentloaded for faster loading
        timeout: 60000 // Increased timeout to 60 seconds
      });
      
      // Wait a bit for dynamic content to load
      await page.waitForTimeout(3000);

      // Wait for page to fully load
      await page.waitForTimeout(2000);

      // Sort by "Posted Date: New to Old"
      console.log('Sorting by Posted Date: New to Old...');
      try {
        // Wait a bit for page to fully render
        await page.waitForTimeout(1000);

        // Approach 1: Try using Puppeteer's select() method (most reliable)
        let sortApplied = false;
        try {
          // Try to find the select element using Puppeteer
          const selectElement = await page.$('select');
          if (selectElement) {
            // Get all options
            const options = await page.$$eval('select option', options => 
              options.map(opt => ({ value: opt.value, text: opt.textContent }))
            );
            
            console.log('Available sort options:');
            options.forEach(opt => console.log(`  - ${opt.text} (value: ${opt.value})`));
            
            // Find the target option - must be "New to Old" not "Old to New"
            // Priority: 1) "Posted Date: New to Old", 2) "New to Old", 3) "Newest"
            const targetOption = options.find(opt => {
              const text = opt.text.toLowerCase();
              // Check for exact "new to old" pattern (not "old to new")
              if (text.includes('old to new')) {
                return false; // Explicitly exclude "old to new"
              }
              // Must have "new to old" or "newest"
              return (text.includes('posted date') && text.includes('new to old')) ||
                     (text.includes('new to old') && !text.includes('old to new')) ||
                     (text.includes('newest') && !text.includes('oldest'));
            });

            if (targetOption) {
              await page.select('select', targetOption.value);
              sortApplied = true;
              console.log(`✅ Selected sort option: ${targetOption.text}`);
            }
          }
        } catch (e) {
          // Fallback to evaluate approach
        }

        // Approach 2: Use page.evaluate if Puppeteer select didn't work
        if (!sortApplied) {
          sortApplied = await page.evaluate(() => {
          // Approach 1: Find select element directly
          const selectSelectors = [
            'select[name*="sort"]',
            'select[id*="sort"]',
            'select[class*="sort"]',
            'select',
          ];

          let sortSelect = null;
          for (const selector of selectSelectors) {
            const selects = document.querySelectorAll(selector);
            for (const select of selects) {
              // Check if it's near a "Sort" label
              const parent = select.closest('div, form, section, label');
              if (parent && parent.textContent && parent.textContent.toLowerCase().includes('sort')) {
                sortSelect = select;
                break;
              }
              // Or check if it has options related to sorting
              const options = Array.from(select.options);
              const hasSortOptions = options.some(opt => 
                opt.textContent.includes('Posted Date') ||
                opt.textContent.includes('Price') ||
                opt.textContent.includes('Sort')
              );
              if (hasSortOptions) {
                sortSelect = select;
                break;
              }
            }
            if (sortSelect) break;
          }

          if (sortSelect) {
            // Find the "Posted Date: New to Old" option - must be "New to Old" not "Old to New"
            const options = Array.from(sortSelect.options);
            const targetOption = options.find(opt => {
              const text = opt.textContent.toLowerCase();
              // Must explicitly contain "new to old" and NOT "old to new"
              const hasNewToOld = (text.includes('posted date') && text.includes('new to old')) ||
                                  (text.includes('new to old') && text.includes('date')) ||
                                  (text.includes('newest') && !text.includes('oldest'));
              // Make sure it's NOT "old to new"
              const isOldToNew = text.includes('old to new');
              return hasNewToOld && !isOldToNew;
            });

            if (targetOption) {
              sortSelect.value = targetOption.value;
              // Trigger change event
              const event = new Event('change', { bubbles: true, cancelable: true });
              sortSelect.dispatchEvent(event);
              
              // Also try input event
              const inputEvent = new Event('input', { bubbles: true, cancelable: true });
              sortSelect.dispatchEvent(inputEvent);
              
              return true;
            }
          }

          // Approach 2: Try to find by label text "Sort:"
          const labels = Array.from(document.querySelectorAll('label, span, div, button'));
          const sortLabel = labels.find(el => {
            const text = el.textContent || '';
            return text.toLowerCase().includes('sort:') || 
                   text.toLowerCase().includes('sort by');
          });

          if (sortLabel) {
            const container = sortLabel.closest('div, form, section');
            if (container) {
              const select = container.querySelector('select');
              if (select) {
                const options = Array.from(select.options);
                const targetOption = options.find(opt => {
                  const text = opt.textContent.toLowerCase();
                  // Must explicitly be "new to old" and NOT "old to new"
                  const hasNewToOld = text.includes('posted date') && text.includes('new to old');
                  const isOldToNew = text.includes('old to new');
                  return hasNewToOld && !isOldToNew;
                });
                if (targetOption) {
                  select.value = targetOption.value;
                  select.dispatchEvent(new Event('change', { bubbles: true }));
                  return true;
                }
              }
            }
          }

          return false;
        });

        if (sortApplied) {
          console.log('✅ Sort applied via evaluate method');
        }
      }

      if (sortApplied) {
        console.log('✅ Sort dropdown found and option selected');
          // Wait for page to reload/update with sorted results
          await page.waitForTimeout(2000);
          
          // Wait for network to be idle (page reloaded)
          try {
            await page.waitForLoadState?.('networkidle') || 
            await page.waitForFunction(() => document.readyState === 'complete', { timeout: 5000 });
          } catch (e) {
            // Fallback: just wait a bit more
            await page.waitForTimeout(2000);
          }
          console.log('✅ Page reloaded with sorted results');
        } else {
          console.log('⚠️  Could not find or interact with sort dropdown');
          console.log('   Continuing without sorting...');
        }
      } catch (error) {
        console.log('⚠️  Error applying sort:', error.message);
        console.log('   Continuing without sorting...');
      }      // Wait for dynamic content: listings load via JS; [data-adid] is inside each card
      await page.waitForTimeout(5000);
      try {
        await page.waitForSelector('[data-adid]', { timeout: 20000 });
        console.log('Found [data-adid] elements');
      } catch (e) {
        console.log('No [data-adid] found after 20s, trying extraction anyway');
      }
      await page.waitForTimeout(3000);
      // Allow lazy-loaded images/content to attach
      await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight)).catch(() => {});
      await page.waitForTimeout(1500);

      // Extract using DOM: card = div.col-xs-12.result-item.enhanced, has [data-adid] and a.inner-link to /a/tesla/...
      const listings = await page.evaluate(() => {
        const results = [];
        const seenCards = new Set();

        // Primary: find by [data-adid] (present in every listing card per your DOM)
        const adIdElements = document.querySelectorAll('[data-adid]');
        adIdElements.forEach((el) => {
          const card = el.closest('div.col-xs-12.result-item.enhanced') ||
                      el.closest('div[class*="result-item"][class*="enhanced"]') ||
                      el.closest('div[class*="result-item"]');
          if (card && !seenCards.has(card)) seenCards.add(card);
        });

        let listingElements = Array.from(seenCards);

        // Fallback: direct selector for card (id is numeric, class has result-item and enhanced)
        if (listingElements.length === 0) {
          listingElements = Array.from(document.querySelectorAll('div.result-item.enhanced'));
        }
        if (listingElements.length === 0) {
          listingElements = Array.from(document.querySelectorAll('div[class*="result-item"][class*="enhanced"]'));
        }
        // Fallback: any div with numeric id that contains .result-title and a link to /a/tesla/
        if (listingElements.length === 0) {
          document.querySelectorAll('a[href*="/a/tesla/model"]').forEach((a) => {
            const href = a.getAttribute('href') || a.href || '';
            if (!/\/a\/tesla\/model%20(s|x)\/[^/]+\/[^/]+\/\d+_\d+_\d+/i.test(href)) return;
            const card = a.closest('div[class*="result-item"]') || a.closest('div[class*="listing-redesign-dt"]');
            if (card && !seenCards.has(card)) seenCards.add(card);
          });
          listingElements = Array.from(seenCards);
        }

        console.log(`Found ${listingElements.length} listing card elements`);

        listingElements.forEach((element) => {
          try {
            // Must have a detail-page link (/a/... with ad id pattern), not a filter link (/cars/...)
            const linkElement = element.querySelector('a.inner-link[href*="/a/tesla/"]') || 
                               element.querySelector('a[href*="/a/tesla/model"]') ||
                               element.querySelector('a[href*="/a/"]');
            
            if (!linkElement) return; // Skip if no listing detail link
            
            let link = linkElement.href || linkElement.getAttribute('href');
            if (!link) return;
            if (!link.startsWith('http')) {
              link = `https://www.autotrader.ca${link}`;
            }
            
            // Only accept links that are listing detail pages: /a/tesla/model%20s/city/ontario/5_123_456
            const detailMatch = link.match(/\/a\/tesla\/model%20(s|x)\/[^/]+\/[^/]+\/(\d+)_(\d+)_(\d+)/i);
            if (!detailMatch) return; // Skip nav/filter links
            
            // Container id is numeric (e.g. 88394008), or take from URL pattern 5_68394008_20250507...
            const finalId = (element.id && /^\d+$/.test(String(element.id).trim())) 
              ? element.id 
              : detailMatch[2];

            // Extract title from result-title / title-with-trim
            const titleElement = element.querySelector('span.title-with-trim') ||
                                element.querySelector('span.result-title') ||
                                element.querySelector('h2.h2-title .result-title');
            const title = titleElement ? titleElement.textContent.trim() : '';
            if (!title) return; // Real listings have a title like "2015 Tesla Model S ..."

            // Extract price - in DOM: div#88394008_price > span.price-amount
            const priceElement = element.querySelector('span.price-amount') ||
                                (element.id && element.querySelector(`div[id="${element.id}_price"] span.price-amount`));
            const price = priceElement ? priceElement.textContent.trim() : '';

            // Extract image - real listings have img.photo-image with autotradercdn
            const imageElement = element.querySelector('img.photo-image[src*="autotradercdn"]') ||
                                element.querySelector('.main-photo img[src*="autotradercdn"]');
            const image = imageElement ? (imageElement.src || imageElement.getAttribute('src') || '') : '';

            const detailsElement = element.querySelector('p.details.used') ||
                                  element.querySelector('p.details');
            const details = detailsElement ? detailsElement.textContent.trim() : '';

            const locationElement = element.querySelector('span.proximity-text.overflow-ellipsis');
            const location = locationElement ? locationElement.textContent.trim() : '';

            const distanceEl = element.querySelector('.proximity-text:not(.overflow-ellipsis)');
            const distance = distanceEl ? distanceEl.textContent.trim().replace(/\s*∙\s*/, '').trim() : '';

            const mileageElement = element.querySelector('span.odometer-proximity');
            const mileage = mileageElement ? mileageElement.textContent.trim() : '';

            const dealerElement = element.querySelector('div.seller-name');
            const dealer = dealerElement ? dealerElement.textContent.trim() : '';

            const yearMatch = (title + ' ' + details).match(/\b(19|20)\d{2}\b/);
            const year = yearMatch ? yearMatch[0] : '';

            results.push({
              id: finalId,
              title: title,
              price: price || 'Price not available',
              link: link,
              details: details || '',
              year: year || '',
              mileage: mileage || '',
              location: location || '',
              distance: distance || '',
              dealer: dealer || '',
              image: image || '',
              scrapedAt: new Date().toISOString()
            });
          } catch (error) {
            console.error('Error extracting listing:', error);
          }
        });

        console.log(`Extracted ${results.length} valid car listings from page`);
        return results;
      });

      // If no listings found with standard selectors, try alternative approach
      if (listings.length === 0) {
        console.log('Trying alternative extraction method...');
        const altListings = await this.extractListingsAlternative(page);
        return altListings;
      }

      return listings;
    } catch (error) {
      console.error(`Error searching for ${model}:`, error.message);
      return [];
    }
  }

  async extractListingsAlternative(page) {
    return await page.evaluate(() => {
      const results = [];
      const seenCards = new Set();

      // Path 1: find cards by [data-adid]
      document.querySelectorAll('[data-adid]').forEach((el) => {
        const card = el.closest('div[class*="result-item"]') || el.closest('div[class*="listing-redesign"]');
        if (card) seenCards.add(card);
      });

      let cards = Array.from(seenCards);

      // Path 2: find by listing detail links if no cards from [data-adid]
      if (cards.length === 0) {
        document.querySelectorAll('a[href*="/a/tesla/model"]').forEach((a) => {
          const href = a.getAttribute('href') || a.href || '';
          if (!/\/a\/tesla\/model%20(s|x)\/[^/]+\/[^/]+\/\d+_\d+_\d+/i.test(href)) return;
          const card = a.closest('div[class*="result-item"]') || a.closest('div[class*="listing-redesign"]');
          if (card) seenCards.add(card);
        });
        cards = Array.from(seenCards);
      }

      const seenLinks = new Set();
      cards.forEach((parent) => {
        const linkEl = parent.querySelector('a[href*="/a/tesla/"]') || parent.querySelector('a[href*="/a/"]');
        if (!linkEl) return;
        let href = linkEl.href || linkEl.getAttribute('href');
        if (!href) return;
        if (!href.startsWith('http')) href = `https://www.autotrader.ca${href}`;
        const detailMatch = href.match(/\/a\/tesla\/model%20(s|x)\/[^/]+\/[^/]+\/(\d+)_(\d+)_(\d+)/i);
        if (!detailMatch || seenLinks.has(href)) return;
        seenLinks.add(href);

        const titleEl = parent.querySelector('span.title-with-trim') || parent.querySelector('span.result-title');
        const title = titleEl ? titleEl.textContent.trim() : '';
        if (!title) return;

        const priceEl = parent.querySelector('span.price-amount') || (parent.id && parent.querySelector(`div[id="${parent.id}_price"] span.price-amount`));
        const price = priceEl ? priceEl.textContent.trim() : '';
        const imgEl = parent.querySelector('img.photo-image[src*="autotradercdn"]');
        const image = imgEl ? (imgEl.src || imgEl.getAttribute('src') || '') : '';
        const detailsEl = parent.querySelector('p.details');
        const details = detailsEl ? detailsEl.textContent.trim() : '';
        const yearMatch = (title + ' ' + details).match(/\b(19|20)\d{2}\b/);
        const year = yearMatch ? yearMatch[0] : '';
        const id = (parent.id && /^\d+$/.test(String(parent.id).trim())) ? parent.id : detailMatch[2];

        results.push({
          id: id,
          title: title,
          price: price || 'Price not available',
          link: href,
          details: details || '',
          year: year || '',
          image: image || '',
          scrapedAt: new Date().toISOString()
        });
      });

      return results;
    });
  }

  buildSearchUrl(model) {
    // Build autotrader.ca search URL based on actual site structure
    // Format: https://www.autotrader.ca/cars/{make}/{model}/{province}/{city}/?params
    const baseUrl = 'https://www.autotrader.ca';
    
    // Map province code to full name
    const provinceNames = {
      'on': 'Ontario',
      'bc': 'British Columbia',
      'ab': 'Alberta',
      'qc': 'Quebec',
      'mb': 'Manitoba',
      'sk': 'Saskatchewan',
      'ns': 'Nova Scotia',
      'nb': 'New Brunswick',
      'nl': 'Newfoundland and Labrador',
      'pe': 'Prince Edward Island',
      'yt': 'Yukon',
      'nt': 'Northwest Territories',
      'nu': 'Nunavut'
    };
    
    const provinceName = provinceNames[this.province.toLowerCase()] || 'Ontario';
    
    // URL encode make and model for path (both should be lowercase)
    const makeEncoded = encodeURIComponent(this.make.toLowerCase());
    const modelEncoded = encodeURIComponent(model.toLowerCase());
    
    // Clean postal code (remove spaces, no URL encoding needed in query param)
    const postalCodeClean = this.postalCode.replace(/\s+/g, '');
    
    // Build URL parameters matching Autotrader.ca format
    // srt=9 is for "Posted Date: New to Old" sorting
    const params = new URLSearchParams({
      rcp: '15', // Result count page
      rcs: '0', // Result count start
      srt: '9', // Sort: 9 = Posted Date: New to Old
      prx: '100', // Price range max (or radius in km)
      prv: provinceName, // Province full name
      loc: postalCodeClean, // Location (postal code, no spaces)
      hprc: 'True', // Has price
      wcp: 'True', // With price
      sts: 'New-Used', // Status (New-Used)
      inMarket: 'advancedSearch' // Search type (advancedSearch, not basicSearch)
    });

    // Build path: /cars/{make}/{model}/{province}/{city}/
    return `${baseUrl}/cars/${makeEncoded}/${modelEncoded}/${this.province}/${this.city}/?${params.toString()}`;
  }
}

module.exports = AutotraderScraper;
