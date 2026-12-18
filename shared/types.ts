export type Transaction = {
  id: string;
  portfolio_id?: string;
  symbol: string;
  type: "BUY" | "SELL";
  quantity: string;
  price: string;
  fees: string;
  trade_date: string;
  notes: string;
  created_at: string;
  updated_at: string;
  sequence: number;
};
export type Profile = {
  display_name: string;
  email: string;
  currency: "INR";
  long_term_days: number;
  created_at: string;
};
export type Price = {
  symbol: string;
  price: string;
  currency: "INR";
  source: "MANUAL" | "DEMO" | "ALPHA_VANTAGE";
  as_of: string;
  fetched_at: string;
  error?: string;
};
export type State = {
  records?: MoneyRecord[];
  historyPrices?: Snapshot[];
  profile: Profile;
  transactions: Transaction[];
  prices: Record<string, Price>;
  revision: number;
  demo: boolean;
  accounts?: Account[];
  policies?: TaxPolicy[];
  sectors?: Record<string, string>;
  audit?: AuditEntry[];
  goal?: InvestmentGoal | null;
};
export type InvestmentGoal = { name: string; target: string };
export type MoneyRecord = { id: string; amount: string } & (
  | { kind: "dividend"; symbol: string; date: string; portfolio_id: string }
  | { kind: "goal"; name: string; saved: string }
  | { kind: "asset" | "debt"; name: string }
);
export type Snapshot = {
  symbol: string;
  date: string;
  price: string;
  source: "MANUAL" | "DEMO" | "ALPHA_VANTAGE";
};
export type Match = {
  id: string;
  portfolio_id: string;
  policy_id: string;
  policy_days: number;
  symbol: string;
  buy_id: string;
  sell_id: string;
  acquired: string;
  sold: string;
  quantity: string;
  buy_price: string;
  sell_price: string;
  buy_fees: number;
  sell_fees: number;
  cost_basis: number;
  proceeds: number;
  gain: number;
  holding_days: number;
  term: "STCG" | "LTCG";
};
export type Holding = {
  symbol: string;
  quantity: number;
  cost_basis: number;
  average_cost: number;
  market_value: number | null;
  unrealized: number | null;
  return_pct: number | null;
  price: Price | null;
  status: string;
  lots: {
    buy_id: string;
    acquired: string;
    quantity: number;
    cost_basis: number;
  }[];
};
export type Portfolio = {
  holdings: Holding[];
  matches: Match[];
  cost_basis: number;
  market_value: number | null;
  priced_market_value: number;
  unrealized: number | null;
  realized: number;
  realized_fy: number;
  fy: number;
  complete_valuation: boolean;
  as_of: string;
  history: { date: string; cost_basis: number; realized: number }[];
};
export type GainsReport = {
  fy: number;
  start: string;
  end: string;
  as_of: string;
  long_term_days: number;
  policies: TaxPolicy[];
  accounts: Account[];
  matches: Match[];
  short_term: number;
  long_term: number;
  total: number;
  proceeds: number;
  cost_basis: number;
  disclaimer: string;
};
export type Account = { id: string; name: string; broker: string };
export type TaxPolicy = {
  id: string;
  name: string;
  effective_from: string;
  long_term_days: number;
  notes: string;
  created_at: string;
};
export type TradeChange = { before?: Transaction; after?: Transaction };
export type AuditEntry = {
  id: string;
  action: string;
  at: string;
  detail: string;
  changes: TradeChange[];
  undo_of?: string;
};
export type Workspace = {
  records?: MoneyRecord[];
  priceDates?: string[];
  accounts: Account[];
  policies: TaxPolicy[];
  sectors: Record<string, string>;
  revision: number;
  goal?: InvestmentGoal | null;
  transaction_count?: number;
};
export type ImportRow = {
  row: number;
  trade?: Omit<Transaction, "id" | "created_at" | "updated_at" | "sequence">;
  duplicate: boolean;
  error?: string;
};
export type ImportPreview = {
  rows: ImportRow[];
  revision: number;
  ready: number;
  duplicates: number;
  error?: string;
};
