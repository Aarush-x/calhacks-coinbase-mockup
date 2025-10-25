// Simple, illustrative strategy engine. These implementations are simplified for demo purposes.
// For production, replace with robust libraries (ta-lib wrappers) and proper backtesting.

function sma(data, period){
  if (!data || data.length < period) return [];
  const res = [];
  for (let i=period-1;i<data.length;i++){
    const slice = data.slice(i-period+1, i+1);
    const sum = slice.reduce((s,d) => s + (d.close||0), 0);
    res.push({date: data[i].date, value: sum/period});
  }
  return res;
}

function rsi(data, period=14){
  // Simple RSI calculation on close prices
  if (!data || data.length < period+1) return [];
  const deltas = [];
  for (let i=1;i<data.length;i++) deltas.push(data[i].close - data[i-1].close);
  let gains = 0, losses = 0;
  for (let i=0;i<period;i++) {
    const d = deltas[i]; if (d>0) gains += d; else losses -= d;
  }
  const res = [];
  let avgGain = gains/period, avgLoss = losses/period;
  let rs = avgLoss === 0 ? 100 : avgGain/avgLoss;
  res.push({date: data[period].date, value: 100 - (100/(1+rs))});
  for (let i=period+1;i<data.length;i++){
    const d = deltas[i-1];
    const gain = d>0?d:0; const loss = d<0? -d:0;
    avgGain = (avgGain*(period-1) + gain)/period;
    avgLoss = (avgLoss*(period-1) + loss)/period;
    rs = avgLoss===0?100:avgGain/avgLoss;
    res.push({date: data[i].date, value: 100 - (100/(1+rs))});
  }
  return res;
}

function macd(data, fast=12, slow=26, signal=9){
  // EMA helper
  function ema(values, period){
    const k = 2/(period+1);
    let emaPrev = values.slice(0,period).reduce((s,v)=>s+v,0)/period;
    const res = [emaPrev];
    for (let i=period;i<values.length;i++){
      emaPrev = values[i]*k + emaPrev*(1-k);
      res.push(emaPrev);
    }
    return res;
  }
  const closes = data.map(d=>d.close);
  if (closes.length < slow) return [];
  const emaFast = ema(closes, fast);
  const emaSlow = ema(closes, slow);
  // align
  const macdLine = [];
  for (let i=0;i<emaSlow.length;i++) macdLine.push(emaFast[i + (emaFast.length - emaSlow.length)] - emaSlow[i]);
  // signal
  const signalLine = ema(macdLine, signal);
  const res = [];
  for (let i=signal;i<macdLine.length;i++){
    res.push({date: data[i + (data.length - macdLine.length)].date, macd: macdLine[i], signal: signalLine[i-signal]});
  }
  return res;
}

function bollinger(data, period=20, mult=2){
  if (!data || data.length < period) return [];
  const res = [];
  for (let i=period-1;i<data.length;i++){
    const slice = data.slice(i-period+1, i+1).map(d=>d.close);
    const mean = slice.reduce((s,v)=>s+v,0)/period;
    const variance = slice.reduce((s,v)=>s + Math.pow(v-mean,2),0)/period;
    const sd = Math.sqrt(variance);
    res.push({date: data[i].date, middle: mean, upper: mean + mult*sd, lower: mean - mult*sd});
  }
  return res;
}

function donchian(data, period=20){
  if (!data || data.length < period) return [];
  const res=[];
  for (let i=period-1;i<data.length;i++){
    const slice = data.slice(i-period+1, i+1).map(d=>d.close);
    res.push({date: data[i].date, upper: Math.max(...slice), lower: Math.min(...slice)});
  }
  return res;
}

module.exports = {sma, rsi, macd, bollinger, donchian};

function evaluateStrategies(data, selectedStrategies = []){
  // data: array of {date, close}
  const last = data[data.length-1];
  const close = last ? last.close : null;
  const results = [];

  function push(name, signal, confidence=0.5){ results.push({name, signal, confidence}); }

  if (selectedStrategies.includes('ma-crossover')){
    const sma50 = sma(data,50); const sma200 = sma(data,200);
    const last50 = sma50[sma50.length-1]; const last200 = sma200[sma200.length-1];
    if (last50 && last200){
      push('ma-crossover', last50.value > last200.value ? 'buy' : 'sell', 0.8);
    } else push('ma-crossover','neutral',0.2);
  }

  if (selectedStrategies.includes('breakout')){
    const period = 20; const slice = data.slice(-period);
    const high = Math.max(...slice.map(d=>d.close));
    if (close > high) push('breakout','buy',0.7); else push('breakout','neutral',0.3);
  }

  if (selectedStrategies.includes('donchian')){
    const dch = donchian(data,20); const lastD = dch[dch.length-1];
    if (lastD){
      if (close > lastD.upper) push('donchian','buy',0.6);
      else if (close < lastD.lower) push('donchian','sell',0.6);
      else push('donchian','neutral',0.3);
    }
  }

  if (selectedStrategies.includes('rsi')){
    const r = rsi(data,14); const lastR = r[r.length-1];
    if (lastR){ if (lastR.value < 30) push('rsi','buy',0.7); else if (lastR.value > 70) push('rsi','sell',0.7); else push('rsi','neutral',0.3); }
  }

  if (selectedStrategies.includes('macd')){
    const m = macd(data); const lastM = m[m.length-1];
    if (lastM){ push('macd', lastM.macd > lastM.signal ? 'buy' : 'sell', 0.6); }
  }

  if (selectedStrategies.includes('bollinger')){
    const b = bollinger(data,20,2); const lastB = b[b.length-1];
    if (lastB){ if (close > lastB.upper) push('bollinger','sell',0.6); else if (close < lastB.lower) push('bollinger','buy',0.6); else push('bollinger','neutral',0.3); }
  }

  // Fallback: if no strategies selected, return neutral
  if (selectedStrategies.length === 0) push('default','neutral',0.5);

  return results;
}

module.exports.evaluateStrategies = evaluateStrategies;
*** End Patch