/**
 * The bookstore's shapes, exactly as docs/bookstore/orchestration/contracts.md section 4. Money is BDT as numbers; days are
 * YYYY-MM-DD (Dhaka); instants are ISO UTC. If this file and the contract differ, stop and ask the orchestrator.
 */

// The API leaves a null field out of its JSON, so every nullable field is optional here: test with `== null`, never `=== null`.
export type Lang = "BN" | "EN" | "BOTH";
export type BookStatus = "DRAFT" | "PUBLISHED" | "HIDDEN";
export type Availability = "IN_STOCK" | "LOW" | "OUT_OF_STOCK";
export type Badge = "NEW" | "BEST" | "SALE" | "OWN" | "LOW";
export type PriceSource = "LIST" | "SALE" | "CAMPAIGN" | "STUDENT";
export type Price = { price: number; listPrice: number; discountPercent: number; source: PriceSource; endsAt?: string | null };
export type WriterRef = { id: string; nameEn: string; nameBn: string };
export type Rating = { average: number; count: number };

export type BookCard = {
  id: string;
  title: string;
  subtitle?: string | null;
  language: Lang;
  writers: WriterRef[];
  publisher?: string | null;
  coverUrl?: string | null;
  price: Price;
  availability: Availability;
  /** Only when LOW. */
  stockLeft?: number | null;
  badges: Badge[];
  /** Null when reviews are off, not shown on cards, or there are none. */
  rating?: Rating | null;
  own: boolean;
  categoryId?: string | null;
};

export type NamedRef = { id: string; titleEn: string; titleBn: string };
export type SetCard = {
  id: string;
  titleEn: string;
  titleBn: string;
  price: number;
  listTotal: number;
  save: number;
  books: { id: string; title: string; coverUrl?: string | null }[];
  available: boolean;
};

export type DeliveryInfo = {
  insideFee: number;
  outsideFee: number;
  freeFrom?: number | null;
  insideDaysEn: string;
  insideDaysBn: string;
  outsideDaysEn: string;
  outsideDaysBn: string;
  codEnabled: boolean;
  codAdvance: boolean;
  pickupEnabled: boolean;
  pickupAddressEn: string;
  pickupAddressBn: string;
  pickupHoursEn: string;
  pickupHoursBn: string;
};
export type ShopInfo = DeliveryInfo & {
  reviewsEnabled: boolean;
  reviewsOnCards: boolean;
  /** Whether the main homepage shows a row of books, and which section (else the first with books). */
  homepageRow: boolean;
  homepageSectionId?: string | null;
  refundPolicyEn?: string;
  refundPolicyBn?: string;
};

export type BookDetail = BookCard & {
  category?: NamedRef | null;
  tags: NamedRef[];
  edition?: string | null;
  publishedYear?: number | null;
  updatedUpto?: string | null;
  pages?: number | null;
  isbn?: string | null;
  /** Sanitised HTML. */
  description?: string | null;
  /** Plain text, one line per entry. */
  contents?: string | null;
  images: { id: string; url: string }[];
  sampleUrl?: string | null;
  sets: SetCard[];
  delivery: DeliveryInfo;
  reviewsEnabled: boolean;
};

export type BookPage = { items: BookCard[]; total: number; page: number; hasMore: boolean; facets: Facets; didYouMean?: string | null };
export type Facets = {
  categories: (NamedRef & { count: number })[];
  tags: (NamedRef & { count: number })[];
  writers: (WriterRef & { count: number })[];
  publishers: { name: string; count: number }[];
  languages: { value: Lang; count: number }[];
  priceMin: number;
  priceMax: number;
  inStock: number;
  onSale: number;
  own: number;
};

export type Suggestions = {
  books: { id: string; title: string; writers: string; coverUrl?: string | null }[];
  writers: WriterRef[];
  categories: NamedRef[];
};
export type Related = { boughtTogether: BookCard[]; byWriter: BookCard[]; inCategory: BookCard[] };
export type WriterPage = { writer: WriterRef & { aboutEn?: string | null; aboutBn?: string | null }; books: BookCard[] };
export type SetDetail = SetCard & { descriptionEn?: string | null; descriptionBn?: string | null; booksFull: BookCard[] };
export type CategoryCount = NamedRef & { count: number };
export type TagCount = NamedRef & { count: number };

export type SectionKind = "MANUAL" | "NEW" | "BEST" | "SALE" | "OWN" | "CATEGORY" | "TAG" | "SETS";
export type SectionView = {
  id: string;
  kind: SectionKind;
  titleEn: string;
  titleBn: string;
  books?: BookCard[] | null;
  sets?: SetCard[] | null;
  /** A browse query string, such as "sort=NEWEST". */
  seeAll?: string | null;
};
export type BannerView = {
  id: string;
  titleEn: string;
  titleBn: string;
  subtitleEn?: string | null;
  subtitleBn?: string | null;
  imageUrl: string;
  linkUrl?: string | null;
};
export type ShopHome = { banners: BannerView[]; sections: SectionView[]; categories: CategoryCount[]; tags: TagCount[]; info: ShopInfo; /** How many books are on sale in all. */ bookCount?: number };

/** Exactly one of bookId and setId; qty 1–20. */
export type CartItem = { bookId?: string; setId?: string; qty: number };
export type DeliveryKind = "INSIDE" | "OUTSIDE" | "PICKUP";
export type PaymentKind = "ONLINE" | "COD" | "PICKUP";
export type QuoteRequest = { items: CartItem[]; deliveryKind?: DeliveryKind | null };
export type QuoteLine = {
  bookId?: string | null;
  setId?: string | null;
  title: string;
  coverUrl?: string | null;
  unitPrice: number;
  listPrice: number;
  qty: number;
  lineTotal: number;
  problem?: null | "GONE" | "OUT_OF_STOCK" | "NOT_ENOUGH_STOCK" | "SHARED_STOCK";
  maxQty?: number | null;
};
export type Quote = {
  lines: QuoteLine[];
  subtotal: number;
  listTotal: number;
  deliveryFee?: number | null;
  freeFrom?: number | null;
  total: number;
  codAllowed: boolean;
  pickupAllowed: boolean;
  codBlockedReason: null | "BLOCKED" | "TOO_MANY_OPEN";
};
/** Where an order goes. A pickup order has only the name and the phone. */
export type Address = { recipientName: string; phone: string; district?: string | null; area?: string | null; addressLine?: string | null };
export type CheckoutRequest = Address & {
  items: CartItem[];
  deliveryKind: DeliveryKind;
  paymentKind: PaymentKind;
  note?: string | null;
  /** Refused with priceChanged when the server's total differs. */
  expectedTotal: number;
};
export type OrderStarted = { orderId: string; orderNo: string; redirectUrl?: string | null };

export type OrderStatus =
  | "AWAITING_PAYMENT"
  | "PLACED"
  | "CONFIRMED"
  | "PACKED"
  | "SHIPPED"
  | "DELIVERED"
  | "READY_FOR_PICKUP"
  | "COLLECTED"
  | "CANCELLED"
  | "RETURNED"
  | "EXPIRED";
export type OrderLine = {
  bookId?: string | null;
  setId?: string | null;
  title: string;
  coverUrl?: string | null;
  unitPrice: number;
  listPrice: number;
  qty: number;
  lineTotal: number;
};
export type TimelineStep = { status: OrderStatus; at: string };
export type CourierInfo = { name: string; trackingCode?: string | null; trackingUrl?: string | null };
export type MyOrderRow = {
  id: string;
  orderNo: string;
  createdAt: string;
  status: OrderStatus;
  total: number;
  due: number;
  itemCount: number;
  coverUrl?: string | null;
};
export type MyOrder = MyOrderRow & {
  lines: OrderLine[];
  address?: Address | null;
  deliveryKind: DeliveryKind;
  paymentKind: PaymentKind;
  subtotal: number;
  listTotal: number;
  deliveryFee: number;
  paid: number;
  note?: string | null;
  courier?: CourierInfo | null;
  timeline: TimelineStep[];
  canPay: boolean;
  canCancel: boolean;
  hasReceipt: boolean;
  cancelReason?: string | null;
};

export type OrderActionKind =
  | "CONFIRM"
  | "PHONE_CONFIRMED"
  | "PACK"
  | "SHIP"
  | "DELIVER"
  | "READY_FOR_PICKUP"
  | "COLLECT"
  | "CASH_RECEIVED"
  | "CANCEL"
  | "REFUND"
  | "RETURN"
  | "NOTE"
  | "RETURN_REFUND"
  | "DELETE"
  | "REVERSE_PAYMENT"
  | "ADDRESS";
export type OrderAction = {
  kind: OrderActionKind;
  courierId?: string;
  trackingCode?: string;
  reason?: string;
  amount?: number;
  note?: string;
  address?: Address;
  phoneConfirmed?: boolean;
};
export type StaffOrderRow = {
  id: string;
  orderNo: string;
  createdAt: string;
  status: OrderStatus;
  buyerName: string;
  phone: string;
  district?: string | null;
  deliveryKind: DeliveryKind;
  paymentKind: PaymentKind;
  total: number;
  due: number;
  itemCount: number;
  phoneConfirmed: boolean;
  /** The buyer has a returned order, or a COD block applies. */
  risky: boolean;
};
export type OrderEvent = { kind: string; status?: OrderStatus | null; note?: string | null; byName?: string | null; at: string };
export type StaffOrder = StaffOrderRow & {
  lines: OrderLine[];
  address?: Address | null;
  note?: string | null;
  subtotal: number;
  listTotal: number;
  deliveryFee: number;
  paid: number;
  courier?: CourierInfo | null;
  events: OrderEvent[];
  /** Allowed now for this caller. */
  nextActions: OrderActionKind[];
  cashReceivedAt?: string | null;
  refundAmount?: number | null;
  refundNote?: string | null;
  cancelReason?: string | null;
  buyer: { userId: string; name: string; orders: number; delivered: number; returned: number; cancelled: number; codBlocked: boolean };
  returns: ReturnView[];
  returnable: Returnable[];
  paidOnline: number;
};
/** trackingUrl may hold {code}. */
export type Courier = { id: string; name: string; trackingUrl?: string | null; active: boolean; position: number };
export type CustomerRow = {
  userId: string;
  name: string;
  phone?: string | null;
  orders: number;
  spent: number;
  delivered: number;
  returned: number;
  lastOrderAt?: string | null;
  codBlocked: boolean;
};
export type CustomerDetail = CustomerRow & { email?: string | null; recent: StaffOrderRow[] };
export type CodBlock = { id: string; userId?: string | null; userName?: string | null; phone?: string | null; reason: string; at: string; byName: string };
/** A book as the overview lists it (less than a StaffBookRow). */
export type OverviewBook = {
  id: string;
  title: string;
  status: BookStatus;
  coverUrl?: string | null;
  stockQty?: number | null;
  manualInStock: boolean;
  availability: Availability;
  sold30: number;
};

export type Overview = {
  sales: {
    today: { amount: number; orders: number };
    days7: { amount: number; orders: number };
    days30: { amount: number; orders: number };
  };
  offlineSales: {
    today: { amount: number; orders: number };
    days7: { amount: number; orders: number };
    days30: { amount: number; orders: number };
  };
  needAction: { placed: number; toConfirmByPhone: number; toPack: number; toShip: number; readyForPickup: number };
  codDue: number;
  lowStock: OverviewBook[];
  outOfStock: number;
  topSellers: { book: OverviewBook; units: number }[];
  searchMisses: SearchMiss[];
  waiting: AlertWaiting[];
};

export type Review = {
  id: string;
  rating: number;
  body?: string | null;
  authorName: string;
  createdAt: string;
  mine: boolean;
  featured: boolean;
  status: "PENDING" | "APPROVED" | "HIDDEN";
};
export type ReviewPage = {
  /** histogram is 1★..5★. */
  summary: { average: number; count: number; histogram: [number, number, number, number, number] };
  items: Review[];
  hasMore: boolean;
  can: "YES" | "SIGN_IN" | "NOT_BUYER" | "OFF";
  textAllowed: boolean;
};
export type StaffReview = Review & { bookId: string; bookTitle: string; userId: string };

export type StaffCategory = NamedRef & { position: number; books: number };
export type StaffTag = NamedRef & { position: number; books: number };
export type StaffWriter = WriterRef & { aboutEn?: string | null; aboutBn?: string | null; books: number };
export type StaffBookRow = {
  id: string;
  title: string;
  writers: string;
  categoryId?: string | null;
  status: BookStatus;
  coverUrl?: string | null;
  listPrice: number;
  price: Price;
  stockQty?: number | null;
  manualInStock: boolean;
  availability: Availability;
  lowStockLevel?: number | null;
  sold30: number;
  updatedAt: string;
};
export type StaffBook = StaffBookRow & {
  subtitle?: string | null;
  language: Lang;
  writerIds: string[];
  tagIds: string[];
  publisher?: string | null;
  edition?: string | null;
  publishedYear?: number | null;
  updatedUpto?: string | null;
  pages?: number | null;
  isbn?: string | null;
  description?: string | null;
  contents?: string | null;
  aliases?: string | null;
  salePrice?: number | null;
  saleStartsAt?: string | null;
  saleEndsAt?: string | null;
  studentPrice?: number | null;
  weightGrams?: number | null;
  own: boolean;
  images: { id: string; url: string }[];
  sampleUrl?: string | null;
  sampleName?: string | null;
  publishedAt?: string | null;
  createdAt: string;
};
/** stockQty is used only when a count starts; later changes go through /stock/adjust. */
export type BookInput = {
  title: string;
  subtitle?: string | null;
  language: Lang;
  categoryId?: string | null;
  writerIds: string[];
  tagIds: string[];
  publisher?: string | null;
  edition?: string | null;
  publishedYear?: number | null;
  updatedUpto?: string | null;
  pages?: number | null;
  isbn?: string | null;
  description?: string | null;
  contents?: string | null;
  aliases?: string | null;
  listPrice: number;
  salePrice?: number | null;
  saleStartsAt?: string | null;
  saleEndsAt?: string | null;
  studentPrice?: number | null;
  weightGrams?: number | null;
  own: boolean;
  stockCounted: boolean;
  stockQty?: number | null;
  manualInStock: boolean;
  lowStockLevel?: number | null;
};
export type BulkInput = {
  ids: string[];
  action: "PUBLISH" | "HIDE" | "CATEGORY" | "SALE_PERCENT" | "CLEAR_SALE";
  categoryId?: string;
  percent?: number;
  startsAt?: string | null;
  endsAt?: string | null;
};
export type ImportPreview = {
  token: string;
  rows: { line: number; action: "CREATE" | "UPDATE"; title: string; errors: string[] }[];
  creates: number;
  updates: number;
  errors: number;
};
export type StaffSet = SetCard & {
  descriptionEn?: string | null;
  descriptionBn?: string | null;
  status: BookStatus;
  bookIds: string[];
  position: number;
};
export type StockMove = {
  id: string;
  bookId: string;
  bookTitle: string;
  delta: number;
  after: number;
  reason:
    | "RECEIVED"
    | "DAMAGED"
    | "CORRECTION"
    | "LOST"
    | "ORDER"
    | "CANCEL"
    | "RETURN"
    | "START"
    | "OFFLINE_SALE"
    | "OFFLINE_VOID"
    | "OFFLINE_RETURN"
    | "SALE_DELETED"
    | "ORDER_DELETED";
  orderNo?: string | null;
  offlineSaleId?: string | null;
  offlineSaleCode?: string | null;
  note?: string | null;
  byName?: string | null;
  at: string;
};
export type AlertWaiting = { bookId: string; title: string; waiting: number; availability: Availability };
export type DiscountScope = "ALL" | "CATEGORY" | "TAG" | "WRITER" | "BOOKS";
export type Discount = {
  id: string;
  title: string;
  kind: "PERCENT" | "FIXED";
  value: number;
  scope: DiscountScope;
  targetId?: string | null;
  bookIds: string[];
  startsAt?: string | null;
  endsAt?: string | null;
  active: boolean;
  /** Books covered now. */
  books: number;
};
export type StaffSection = {
  id: string;
  kind: SectionKind;
  titleEn: string;
  titleBn: string;
  targetId?: string | null;
  bookIds: string[];
  maxItems: number;
  visible: boolean;
  startsAt?: string | null;
  endsAt?: string | null;
  position: number;
};
export type StaffBanner = {
  id: string;
  titleEn: string;
  titleBn: string;
  subtitleEn?: string | null;
  subtitleBn?: string | null;
  imageUrl: string;
  linkUrl?: string | null;
  visible: boolean;
  startsAt?: string | null;
  endsAt?: string | null;
  position: number;
};
export type SearchMiss = { query: string; count: number; lastAt: string };
export type ShopSettings = {
  insideFee: number;
  outsideFee: number;
  freeFrom?: number | null;
  insideDaysEn: string;
  insideDaysBn: string;
  outsideDaysEn: string;
  outsideDaysBn: string;
  codEnabled: boolean;
  codAdvance: boolean;
  codMaxOpen: number;
  codBlockAfterReturns?: number | null;
  pickupEnabled: boolean;
  pickupAddressEn: string;
  pickupAddressBn: string;
  pickupHoursEn: string;
  pickupHoursBn: string;
  orderPrefix: string;
  invoiceFooterEn: string;
  invoiceFooterBn: string;
  lowStockDefault: number;
  newDays: number;
  bestCount: number;
  studentPriceEnabled: boolean;
  reviewsEnabled: boolean;
  reviewsWho: "BUYERS" | "SIGNED_IN";
  reviewsModeration: "APPROVE_FIRST" | "PUBLISH_AT_ONCE";
  reviewsText: boolean;
  reviewsOnCards: boolean;
  homepageRow: boolean;
  homepageSectionId?: string | null;
  slipSenderName: string;
  slipSenderPhone: string;
  slipSenderAddress: string;
  refundPolicyEn: string;
  refundPolicyBn: string;
};

// Client round, 22 Dec 2026 (docs/client-round/CONTRACTS.md section 4).
export type ReturnReason = "CUSTOMER_RETURNED" | "COURIER_FAILED" | "PAYMENT_FAILED" | "DAMAGED" | "OTHER";
export type RefundMethod = "CASH" | "BKASH" | "NAGAD" | "CARD" | "BANK" | "SSLCOMMERZ" | "OTHER";
export type ReturnLineView = {
  bookId?: string | null;
  setId?: string | null;
  offlineItemId?: string | null;
  title: string;
  qty: number;
  restock: boolean;
};
export type ReturnView = {
  id: string;
  reason: ReturnReason;
  note?: string | null;
  refundAmount: number;
  refundMethod?: RefundMethod | null;
  refundedOn: string;
  byName?: string | null;
  at: string;
  lines: ReturnLineView[];
};
export type ReturnInput = {
  lines: { lineId?: string; bookId?: string; setId?: string; qty: number; restock: boolean }[];
  reason: ReturnReason;
  note: string | null;
  refundAmount: number;
  refundMethod: RefundMethod | null;
  refundedOn: string;
};
export type DeletePreview = { code: string; copies: { bookId: string; title: string; qty: number }[]; paidUnrefunded?: number | null };
export type OfflineSaleStatus = "ACTIVE" | "CANCELLED" | "PARTLY_RETURNED" | "RETURNED";
export type OfflineCourier = {
  name: string;
  phone: string;
  district: string;
  area?: string | null;
  addressLine: string;
  courierId?: string | null;
  courierName?: string | null;
  collectAmount: number;
  weightGrams?: number | null;
};
export type OfflineDiscountInput = { kind: "PERCENT" | "AMOUNT" | "TOTAL"; value: number };
export type Returnable = {
  bookId?: string | null;
  setId?: string | null;
  title: string;
  sold: number;
  returned: number;
  unitPrice: number;
};
export type Slip = {
  code: string;
  date: string;
  recipient: { name: string; phone: string; district?: string; area?: string; addressLine?: string };
  courierName?: string | null;
  collect: number;
  weightGrams?: number | null;
  copies: number;
  lines: { title: string; qty: number }[];
};
export type SlipSheet = { sender: { name: string; phone?: string; address?: string }; slips: Slip[] };
export type ShopAttention = {
  toConfirm: number;
  toConfirmByPhone: number;
  toPack: number;
  toShip: number;
  refundsDue: number;
  outOfStock: number;
  lowStock: number;
  reviewsPending: number;
};
