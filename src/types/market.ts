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

export type TabId = 'market' | 'saved' | 'markets' | 'erp';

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

export type ProductOrigin = 'local' | 'imported';

export interface RateSnapshot {
  version: number;
  generatedAtMs: number;
  /** Per-product generated overrides (city-baseline price, previousPrice, and histories) */
  overrides: Record<
    string,
    {
      price: number;
      previousPrice: number;
      history7d: number[];
      history30d: number[];
    }
  >;
}

export interface MarketRate {
  id: string;
  product: string;
  banglaName: string;
  variety: string;
  varietyBn: string;
  category: RateCategory;
  origin: ProductOrigin;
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
  publishedHistoryDays?: number;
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
  flagCount?: number;
  status: 'active' | 'archived';
  createdAtMs: number;
  updatedAtMs: number;
}

export interface CustomItem {
  id: string;
  name: string;
  category: RateCategory;
  unit: string;
  price: number;
  qty: number;
  checked: boolean;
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

export type ErpRole = 'admin' | 'price_officer' | 'shopper';

export interface ErpRoleRecord {
  uid: string;
  label: string;
  role: 'admin' | 'price_officer';
  assignedBy: string;
  updatedAtMs: number;
}

export interface PublishedProductPrice {
  retail: number;
  wholesale: number;
  dealer: number;
  previousRetail: number;
}

export interface PublishedPriceSheet {
  version: number;
  effectiveDate: string;
  note?: string;
  prices: Record<string, PublishedProductPrice>;
  publishedByUid: string;
  publishedByName: string;
  changedCount: number;
  updatedAtMs: number;
}

export interface DailyPriceSheetRecord {
  id: string;
  version: number;
  effectiveDate: string;
  action: 'publish' | 'rollback';
  note?: string;
  prices: Record<string, PublishedProductPrice>;
  publishedByUid: string;
  publishedByName: string;
  changedCount: number;
  publishedAtMs: number;
}

export interface CatalogProductOverride {
  id: string;
  product: string;
  banglaName: string;
  variety: string;
  varietyBn: string;
  category: RateCategory;
  origin: ProductOrigin;
  unit: string;
  unitBn: string;
  unitShort: string;
  unitShortBn: string;
  basePrice: number;
  stockQty?: number;
  active: boolean;
  isCustom: boolean;
  updatedByUid: string;
  updatedAtMs: number;
}

export interface DailyPriceHistoryPoint {
  dateKey: string; // YYYY-MM-DD
  version: number;
  prices: Record<string, number>; // productId -> retail price
  updatedAtMs: number;
}

export type PriceTier = 'retail' | 'wholesale' | 'dealer';

export interface DealerAccount {
  id: string;
  name: string;
  phone: string;
  cityId: CityId;
  marketName: string;
  tier: PriceTier;
  totalBilled: number;
  totalPaid: number;
  note?: string;
  updatedAtMs: number;
}

export interface DealerOrderItem {
  productId: string;
  name: string;
  qty: number;
  unit: string;
  unitPrice: number;
  lineTotal: number;
}

export type OrderStatus = 'pending' | 'dispatched' | 'delivered' | 'cancelled';
export type PaymentStatus = 'paid' | 'partial' | 'unpaid';

export interface DealerOrder {
  id: string;
  invoiceNo: string;
  dealerId: string;
  dealerName: string;
  dealerPhone: string;
  tier: PriceTier;
  items: DealerOrderItem[];
  subtotal: number;
  discount: number;
  totalAmount: number;
  paidAmount: number;
  paymentStatus: PaymentStatus;
  status: OrderStatus;
  note?: string;
  createdByUid: string;
  createdByName: string;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface AlertBroadcast {
  id: string;
  title: string;
  message: string;
  effectiveDate: string;
  droppedCount: number;
  droppedItems: Array<{
    productId: string;
    name: string;
    fromPrice: number;
    toPrice: number;
  }>;
  createdByUid: string;
  createdByName: string;
  createdAtMs: number;
}

