import type { Express } from 'express';
import { z } from 'zod';
import { marketChartUrl } from '../shared/market-chart.js';
export function registerMarketChart(app: Express) {
  app.get('/market-chart', (req, res) => {
    const symbol = z.string().regex(/^BSE:[A-Z0-9][A-Z0-9&._-]{0,29}$/).parse(req.query.symbol);
    res.redirect(302, marketChartUrl(symbol));
  });
}
