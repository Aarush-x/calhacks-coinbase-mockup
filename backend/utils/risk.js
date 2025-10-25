// Simple risk-based suggestion engine

function suggestTrade({symbol, quote, riskProfile = 'balanced', capital = 1000}) {
  const price = quote.price;
  const profiles = {
    conservative: {riskPct: 0.01, stopLossPct: 0.03, targetPct: 0.04},
    balanced: {riskPct: 0.02, stopLossPct: 0.06, targetPct: 0.08},
    aggressive: {riskPct: 0.05, stopLossPct: 0.12, targetPct: 0.2}
  };

  const p = profiles[riskProfile] || profiles.balanced;
  const allocation = capital * p.riskPct; // amount to risk per trade
  const qty = Math.max(1, Math.floor(allocation / price));
  const stopLoss = +(price * (1 - p.stopLossPct)).toFixed(2);
  const target = +(price * (1 + p.targetPct)).toFixed(2);

  return {
    symbol,
    price,
    qty,
    allocation,
    stopLoss,
    target,
    riskProfile
  };
}

module.exports = {suggestTrade};
