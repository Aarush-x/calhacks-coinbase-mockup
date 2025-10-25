const axios = require('axios');

// Alpha Vantage NEWS_SENTIMENT integration (company-specific)
// Docs: https://www.alphavantage.co/documentation/#news-sentiment

async function getAlphaVantageSentiment(symbol, keywords = []) {
  const key = process.env.ALPHAVANTAGE_API_KEY;
  if (!key) return {available: false};

  const url = `https://www.alphavantage.co/query?function=NEWS_SENTIMENT&tickers=${encodeURIComponent(symbol)}&apikey=${encodeURIComponent(key)}`;
  try {
    const res = await axios.get(url);
    const data = res.data;
    if (data['Error Message']) {
      return {available: true, error: data['Error Message'], raw: data};
    }
    // data['feed'] is an array of articles
    const feed = data.feed || [];
    // Filter feed by keywords (case-insensitive) if provided
    const filtered = keywords.length > 0 ? feed.filter(a => {
      const txt = ((a.title||'') + ' ' + (a.summary||'') + ' ' + (a.source||'')).toLowerCase();
      return keywords.some(k => txt.includes(k.toLowerCase()));
    }) : feed;

    // Simple scoring: use sentiment.score_tag if present, otherwise wordlist
    let score = 0; let counts = {positive:0, negative:0, neutral:0};
    for (const a of filtered) {
      if (a['sentiment'] && a['sentiment']['overall']) {
        const s = a['sentiment']['overall'].toLowerCase();
        if (s === 'positive') { score++; counts.positive++; }
        else if (s === 'negative') { score--; counts.negative++; }
        else counts.neutral++;
      } else {
        counts.neutral++;
      }
    }

    return {available: true, source: 'alphavantage', score, counts, articles: filtered.map(a => ({title: a.title, url: a.url, source: a.source})) };
  } catch (err) {
    if (err.response) return {available: true, error: `AlphaVantage status ${err.response.status}`, status: err.response.status, data: err.response.data};
    return {available: true, error: err.message};
  }
}

module.exports = {getAlphaVantageSentiment};
