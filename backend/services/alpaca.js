const Alpaca = require('@alpacahq/alpaca-trade-api');

module.exports = function createAlpacaClient() {
  const apiKey = process.env.ALPACA_API_KEY;
  const apiSecret = process.env.ALPACA_API_SECRET;
  const usePaper = (process.env.ALPACA_PAPER || 'true') === 'true';

  if (!apiKey || !apiSecret) {
    throw new Error('ALPACA_API_KEY and ALPACA_API_SECRET must be set');
  }

  const client = new Alpaca({
    keyId: apiKey,
    secretKey: apiSecret,
    paper: usePaper,
    usePolygon: false
  });

  return {
    getAccount: () => client.getAccount(),
    createOrder: (order) => client.createOrder(order),
    getPositions: () => client.getPositions()
  };
};
