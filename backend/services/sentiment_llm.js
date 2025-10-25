const OpenAI = require('openai');

async function llmScoreArticles(articles) {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) return {available:false};

  const client = new OpenAI({apiKey});
  // Build a prompt: short instructions + list of titles
  const titles = articles.map(a => `- ${a.title} ${a.url ? ' ' + a.url : ''}`).join('\n');
  const prompt = `You are a financial assistant. Given the following news headlines about a single company, give an overall sentiment rating as one of: positive, neutral, negative. Also give a short explanation (1 sentence) and a numeric score between -1 (very negative) and 1 (very positive).\n\nHeadlines:\n${titles}\n\nRespond JSON only with keys: sentiment, score, explanation.`;

  try {
    const resp = await client.chat.completions.create({
      model: 'gpt-4o-mini',
      messages: [{role:'user', content: prompt}],
      max_tokens: 200,
      temperature: 0
    });

    const text = resp.choices?.[0]?.message?.content || resp.choices?.[0]?.text || '';
    try {
      // try parse JSON
      const parsed = JSON.parse(text);
      return {available:true, llm: parsed};
    } catch (e) {
      return {available:true, llmRaw: text};
    }
  } catch (err) {
    // Gracefully return error info (don't throw) so caller can fall back
    if (err.response) {
      return {available:true, error: err.response.statusText || 'OpenAI API error', status: err.response.status, data: err.response.data};
    }
    return {available:true, error: err.message || 'OpenAI request failed'};
  }
}

module.exports = {llmScoreArticles};
