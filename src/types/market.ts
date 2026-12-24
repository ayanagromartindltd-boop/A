export type CityId =
  | 'dhaka'
  | 'chattogram'
  | 'sylhet'
  | 'rajshahi'
  | 'khulna'
  | 'barishal'
  | 'rangpur'
  | 'mymensingh';

export type Language = 'en' | 'bn';

export type RateCategory =
  | 'Essentials'
  | 'Vegetables'
  | 'Fish & Meat'
  | 'Dairy & Eggs'
  | 'Spices'
  | 'Pantry';

export type PriceDirection = 'down' | 'up' | 'steady';

export type TrendFilter = 'all' | PriceDirection;

export type SortOption = 'default' | 'price-asc' | 'price-desc' | 'drop' | 'rise';

export type TabId = 'market' | 'saved' | 'markets';

export interface MarketPrice {
  marketId: string;
  marketName: string;
  marketBanglaName: string;
  area: string;
  price: number;
  isLive?: boolean;
  confirmCount?: number;
}

export interface PortionOption {
  label: string;
  labelBn: string;
  multiplier: number;
}

export interface MarketRate {
  id: string;
  product: string;
  banglaName: string;
  variety: string;
  varietyBn: string;
  category: RateCategory;
  unit: string;
  unitBn: string;
  unitShort: string;
  unitShortBn: string;
  price: number;
  previousPrice: number;
  minPrice: number;
  maxPrice: number;
  market: string;
  marketBangla: string;
  updatedLabel: string;
  tip: string;
  tipBn: string;
  storageNote: string;
  storageNoteBn: string;
  history7d: number[];
  history30d: number[];
  marketPrices: MarketPrice[];
  portions: PortionOption[];
  liveReportCount?: number;
  latestReportAt?: number;
}

export interface LocalMarketInfo {
  id: string;
  cityId: CityId;
  name: string;
  banglaName: string;
  area: string;
  areaBn: string;
  bestFor: RateCategory[];
  hours: string;
  hoursBn: string;
  relativePercent: number;
  note: string;
  noteBn: string;
}

export interface CityInfo {
  id: CityId;
  name: string;
  banglaName: string;
  multiplier: number;
  markets: LocalMarketInfo[];
}

export interface PriceReport {
  id: string;
  authorUid: string;
  authorName: string;
  cityId: CityId;
  marketId: string;
  marketName: string;
  productId: string;
  price: number;
  note?: string;
  confirmCount: number;
  status: 'active' | 'archived';
  createdAtMs: number;
  updatedAtMs: number;
}

export interface ShoppingTrip {
  id: string;
  ownerId?: string;
  marketName: string;
  cityId: CityId;
  totalSpend: number;
  budgetCap: number;
  itemCount: number;
  summary?: string;
  createdAtMs: number;
}
