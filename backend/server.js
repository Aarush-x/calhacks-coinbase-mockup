require('dotenv').config();
const express = require('express');
const cors = require('cors');
const AlpacaClient = require('./services/alpaca');
const priceService = require('./services/price');
const sentimentService = require('./services/sentiment');
const risk = require('./utils/risk');

const app = express();
app.use(express.json());
app.use(cors());

// Serve demo frontend
const path = require('path');
app.use('/demo', express.static(path.join(__dirname, '..', 'frontend')));

const PORT = process.env.PORT || 3000;

// Health
app.get('/health', (req, res) => res.json({status: 'ok'}));

// Alpaca/connect (read-only account info)
app.get('/alpaca/account', async (req, res) => {
  try {
    const alpaca = AlpacaClient();
    const account = await alpaca.getAccount();
    res.json(account);
  } catch (err) {
    res.status(500).json({error: err.message});
  }
});

// Place a simple market order (paper only) - expects body: {symbol, qty, side}
app.post('/alpaca/order', async (req, res) => {
  try {
    const {symbol, qty, side, type = 'market', time_in_force = 'day'} = req.body;
    const alpaca = AlpacaClient();
    const order = await alpaca.createOrder({symbol, qty, side, type, time_in_force});
    res.json(order);
  } catch (err) {
    res.status(500).json({error: err.message});
  }
});

// Price endpoint
app.get('/price/:symbol', async (req, res) => {
  try {
    const symbol = req.params.symbol.toUpperCase();
    const data = await priceService.getQuote(symbol);
    res.json(data);
  } catch (err) {
    res.status(500).json({error: err.message});
  }
});

// History endpoint for charting
app.get('/history/:symbol', async (req, res) => {
  try {
    const symbol = req.params.symbol.toUpperCase();
    const range = req.query.range || '6mo';
    const interval = req.query.interval || '1d';
    const data = await priceService.getHistory(symbol, range, interval);
    res.json({symbol, data});
  } catch (err) {
    res.status(500).json({error: err.message});
  }
});

// Sentiment endpoint
app.get('/sentiment/:query', async (req, res) => {
  try {
    const q = req.params.query;
    const s = await sentimentService.getSentiment(q);
    res.json(s);
  } catch (err) {
    res.status(500).json({error: err.message});
  }
});

// Suggest trade based on risk profile
app.post('/suggest', async (req, res) => {
  try {
    const {symbol, riskProfile, capital, strategies = []} = req.body;
    const sym = symbol.toUpperCase();
    const quote = await priceService.getQuote(sym);
    const history = await priceService.getHistory(sym, '6mo', '1d');
    const strategyEngine = require('./utils/strategies');
    const stratResults = strategyEngine.evaluateStrategies(history, strategies);

    // sentiment
    const sentiment = await sentimentService.getSentiment(sym);

    // factor risk profile and sentiment into a suggested allocation
    const base = risk.suggestTrade({symbol: sym, quote, riskProfile, capital});

    // simple weighting: if sentiment.llm indicates positive, increase allocation
    let sentimentFactor = 1;
    if (sentiment.llm && sentiment.llm.llm && sentiment.llm.llm.score) {
      const s = Number(sentiment.llm.llm.score);
      sentimentFactor = 1 + (s * 0.5); // scale
    }

    // aggregate strategy signals to a directional bias
    const buySignals = stratResults.filter(s=>s.signal==='buy').length;
    const sellSignals = stratResults.filter(s=>s.signal==='sell').length;
    const direction = buySignals > sellSignals ? 'buy' : (sellSignals > buySignals ? 'sell' : 'neutral');

    const suggestedQty = Math.max(1, Math.floor((base.allocation * sentimentFactor) / quote.price));

    res.json({symbol: sym, quote, base, strategies: stratResults, sentiment, direction, suggestedQty});
  } catch (err) {
    res.status(500).json({error: err.message});
  }
});

app.listen(PORT, () => console.log(`Backend listening on ${PORT}`));
