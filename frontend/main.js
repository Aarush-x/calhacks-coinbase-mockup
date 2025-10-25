const $ = sel => document.querySelector(sel);

async function api(path, opts){
  const res = await fetch(path, opts);
  return res.json();
}

// Chart.js loader
let ChartLib;
async function ensureChart(){
  if (!ChartLib){
    const script = document.createElement('script');
    script.src = 'https://cdn.jsdelivr.net/npm/chart.js';
    document.head.appendChild(script);
    await new Promise(r=>script.onload = r);
    ChartLib = window.Chart;
  }
  return ChartLib;
}

// UI helpers
function show(el){ el.style.display = 'block'; }
function hide(el){ el.style.display = 'none'; }

// Price button: show formatted card and chart
$('#priceBtn').onclick = async () => {
  const s = $('#symbol').value.trim().toUpperCase();
  if (!s) return alert('enter symbol');
  const r = await api(`/price/${s}`);
  // show simple modal card
  alert(`${s} price: $${r.price} (${(r.percentChange||0).toFixed(2)}%)`);
  const hist = await api(`/history/${s}`);
  renderChart(hist.data || []);
};

// Sentiment
$('#sentimentBtn').onclick = async () => {
  const s = $('#symbol').value.trim();
  if (!s) return alert('enter symbol');
  const r = await api(`/sentiment/${encodeURIComponent(s)}`);
  renderSentiment(r);
};

function renderSentiment(r){
  show($('#sentimentPanel'));
  $('#sourceBadge').textContent = r.source || 'newsdata';
  $('#rawScore').textContent = r.score ?? '-';
  $('#llmScore').textContent = (r.llm && (r.llm.llm?.score || r.llm.llmRaw || (r.llm.llm && r.llm.llm.score))) || '-';

  const pos = [];
  const neg = [];
  const neu = [];
  const positiveWords = ['great','surpass','soars','gain','up','beat','good','outperform'];
  const negativeWords = ['plunge','drop','lose','fall','down','short','lawsuit','plunge','miss'];

  const articles = r.articles || [];
  for (const a of articles){
    const t = (a.title||'').toLowerCase();
    let added=false;
    for (const w of positiveWords) if (t.includes(w)){ pos.push(a); added=true; break }
    if (added) continue;
    for (const w of negativeWords) if (t.includes(w)){ neg.push(a); added=true; break }
    if (added) continue;
    neu.push(a);
  }

  function fill(id, list){
    const el = $(id); el.innerHTML = '';
    (list.slice(0,5)).forEach(a => {
      const li = document.createElement('li');
      li.innerHTML = `<a href="#" data-url="${a.url}" class="articleLink">${a.title}</a><div style="font-size:11px;color:#64748b">${a.source}</div>`;
      el.appendChild(li);
    });
  }
  fill('#posList', pos);
  fill('#negList', neg);
  fill('#neuList', neu);

  document.querySelectorAll('.articleLink').forEach(a=>a.onclick = (e)=>{ e.preventDefault(); const url = e.target.getAttribute('data-url'); openArticle(url); });
}

// Suggest
$('#suggestBtn').onclick = async () => {
  const s = $('#symbol').value.trim().toUpperCase();
  const risk = $('#risk').value;
  const capital = Number($('#capital').value) || 1000;
  const sel = Array.from($('#strategySelect').selectedOptions).map(o=>o.value);
  const r = await api(`/suggest`, {method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({symbol:s, riskProfile:risk, capital, strategies: sel})});
  renderSuggestion(r);
};

function renderSuggestion(r){
  show($('#suggestPanel'));
  const el = $('#suggestContent');
  el.innerHTML = `
    <div><strong>Direction:</strong> ${r.direction}</div>
    <div><strong>Suggested Qty:</strong> ${r.suggestedQty}</div>
    <div><strong>Strategies:</strong> ${r.strategies.map(s=>`${s.name}(${s.signal})`).join(', ')}</div>
    <div><strong>Sentiment summary:</strong> ${r.sentiment && r.sentiment.llm && r.sentiment.llm.llm ? r.sentiment.llm.llm.sentiment + ' ('+ r.sentiment.llm.llm.score +')' : 'N/A'}</div>
  `;
}

// Buy
$('#buyBtn').onclick = async () => {
  const s = $('#symbol').value.trim().toUpperCase();
  if (!s) return alert('enter symbol');
  const qty = Number(prompt('Qty to buy', '1')) || 1;
  const body = {symbol: s, qty, side: 'buy', type: 'market', time_in_force: 'day'};
  const r = await api('/alpaca/order', {method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify(body)});
  alert('Order response: ' + (r.id || JSON.stringify(r)));
};

// Chart rendering
async function renderChart(data){
  if (!data || data.length===0) return;
  const Chart = await ensureChart();
  const ctx = document.getElementById('priceChart').getContext('2d');
  const labels = data.map(d=>new Date(d.date).toLocaleDateString());
  const closes = data.map(d=>d.close);
  if (window._priceChart) window._priceChart.destroy();
  window._priceChart = new Chart(ctx, {
    type: 'line',
    data: {labels, datasets:[{label:'Close', data: closes, borderColor:'#0ea5a4', backgroundColor:'rgba(14,165,164,0.1)'}]},
    options: {responsive:true, maintainAspectRatio:false}
  });
  show($('#chartPanel'));
}

// Article modal
function openArticle(url){
  $('#articleFrame').src = url;
  show($('#articleModal'));
}
$('#closeModal').onclick = ()=>{ hide($('#articleModal')); $('#articleFrame').src='about:blank'; };

// live demo load defaults
$('#symbol').value = 'AAPL';
