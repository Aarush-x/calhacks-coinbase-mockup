const axios = require('axios');

// Simple sentiment: fetch headlines from NewsData.io and score with a tiny wordlist.
// Requires NEWSDATA_API_KEY in .env

const POSITIVE = ['gain', 'bull', 'beat', 'surge', 'rise', 'up', 'outperform', 'record'];
const NEGATIVE = ['drop', 'bear', 'miss', 'decline', 'down', 'plunge', 'selloff', 'fraud'];

const {getAlphaVantageSentiment} = require('./sentiment_av');
const {llmScoreArticles} = require('./sentiment_llm');

async function getSentiment(query) {
  // query is expected to be a ticker symbol or company name
  const alphaKey = process.env.ALPHAVANTAGE_API_KEY;
  const newsdataKey = process.env.NEWSDATA_API_KEY;

  // Build keyword list from query (ticker + basic company name heuristics)
  const keywords = [query];
  // If query is like AAPL, add common company name mapping for a few heavy tickers (extendable)
  const basicNames = {
    AAPL: ['apple', 'apple inc'],
    MSFT: ['microsoft', 'microsoft corp'],
    GOOGL: ['google', 'alphabet'],
    AMZN: ['amazon'],
    TSLA: ['tesla']
  };
  if (basicNames[query.toUpperCase()]) keywords.push(...basicNames[query.toUpperCase()]);

  // Prefer AlphaVantage if key present
  if (alphaKey) {
    const av = await getAlphaVantageSentiment(query.toUpperCase(), keywords);
    if (av && av.available && av.articles && av.articles.length > 0) {
      // If OpenAI is configured, re-score articles with LLM for better accuracy
      if (process.env.OPENAI_API_KEY) {
        const llm = await llmScoreArticles(av.articles || []);
        // attach llm result even if it contains an error; don't fail the main response
        return {...av, llm};
      }
      return av;
    }
    // If AlphaVantage returns available but no articles, continue to NewsData fallback
  }

  if (!newsdataKey) return {error: 'No news provider configured (set ALPHAVANTAGE_API_KEY or NEWSDATA_API_KEY)'};

  const baseUrl = `https://newsdata.io/api/1/news?apikey=${encodeURIComponent(newsdataKey)}&q=${encodeURIComponent(query)}&language=en`;
  let res;
  try {
    // Try with explicit page=1 first
    res = await axios.get(baseUrl + `&page=1`);
  } catch (err) {
    if (err.response) {
      const status = err.response.status;
      const data = err.response.data;
      // Handle pagination unsupported filter: retry without page param
      if (status === 422 && data && data.code === 'UnsupportedFilter') {
        try {
          res = await axios.get(baseUrl);
        } catch (err2) {
          if (err2.response) {
            return {query, error: `NewsData retry failed with status ${err2.response.status}`, status: err2.response.status, data: err2.response.data};
          }
          return {query, error: err2.message};
        }
      } else {
        if (status === 422) {
          return {query, error: 'NewsData returned 422 Unprocessable Entity. Check API key or query format.', status, data};
        }
        return {query, error: `NewsData request failed with status ${status}`, status, data};
      }
    }
    // Network or other error
    return {query, error: err.message};
  }

  const articles = (res.data && res.data.results) || [];
  let score = 0;
  const counts = {positive: 0, negative: 0, neutral: 0};

  for (const a of articles) {
    const txt = ((a.title || '') + ' ' + (a.description || '')).toLowerCase();
    let local = 0;
    for (const p of POSITIVE) if (txt.includes(p)) { score++; local++; counts.positive++; }
    for (const n of NEGATIVE) if (txt.includes(n)) { score--; local--; counts.negative++; }
    if (local === 0) counts.neutral++;
  }

  const result = {
    query,
    score,
    counts,
    articles: articles.map(a => ({title: a.title, url: a.link || a.url, source: a.source_id || a.creator}))
  };

  if (process.env.OPENAI_API_KEY) {
    const llm = await llmScoreArticles(result.articles || []);
    return {...result, llm};
  }

  return result;
}

module.exports = {getSentiment};
