const NodeCache = require('node-cache');
const cache = new NodeCache({stdTTL: Number(process.env.YAHOO_CACHE_TTL) || 5});

let yf; // will hold the dynamically imported module
async function ensureYf() {
  if (!yf) {
    const mod = await import('yahoo-finance2');
    const exported = mod.default || mod;
    // If the package exported a constructor/class, instantiate it so methods like quote are available on the instance.
    if (typeof exported === 'function') {
      try {
        yf = new exported();
      } catch (e) {
        // fallback: if it isn't constructable, use it directly
        yf = exported;
      }
    } else {
      yf = exported;
    }
  }
  return yf;
}

async function getQuote(symbol) {
  const key = `quote:${symbol}`;
  const cached = cache.get(key);
  if (cached) return cached;

  const yfModule = await ensureYf();
  const quote = await yfModule.quote(symbol);
  const out = {
    symbol: symbol,
    price: quote.regularMarketPrice,
    change: quote.regularMarketChange,
    percentChange: quote.regularMarketChangePercent,
    timestamp: quote.regularMarketTime
  };

  cache.set(key, out);
  return out;
}

module.exports = {getQuote};

async function getHistory(symbol, range = '6mo', interval = '1d') {
  const key = `history:${symbol}:${range}:${interval}`;
  const cached = cache.get(key);
  if (cached) return cached;

  const yfModule = await ensureYf();
  // yahoo-finance2 supports historical with options; try a couple variants
  let data;
  try {
    // prefer range option
    data = await yfModule.historical(symbol, {period: range, interval});
  } catch (e) {
    // fallback to chart or other method
    try {
      data = await yfModule.chart(symbol, {range});
      // normalize chart format to array of {date, close}
      if (Array.isArray(data)) {
        data = data.map(d => ({date: d.date, close: d.close}));
      } else if (data && data.result && data.result[0] && data.result[0].indicators && data.result[0].indicators.quote) {
        const quotes = data.result[0].indicators.quote[0];
        const timestamps = data.result[0].timestamp || [];
        const arr = timestamps.map((t, i) => ({date: new Date(t*1000).toISOString(), close: quotes.close[i]}));
        data = arr;
      }
    } catch (e2) {
      throw new Error('Failed to fetch history: ' + (e2.message || e.message));
    }
  }

  // Ensure array of {date, close}
  if (!Array.isArray(data)) data = [];
  cache.set(key, data);
  return data;
}

module.exports.getHistory = getHistory;
