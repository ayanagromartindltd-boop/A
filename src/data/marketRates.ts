import { getCityById } from './cities';
import type {
  CatalogProductOverride,
  CityId,
  DailyPriceHistoryPoint,
  MarketPrice,
  MarketRate,
  PortionOption,
  PriceReport,
  ProductOrigin,
  PublishedPriceSheet,
  RateCategory,
  RateSnapshot,
} from '../types/market';

export const RATE_CATEGORIES: RateCategory[] = [
  'Essentials',
  'Vegetables',
  'Fish & Meat',
  'Dairy & Eggs',
  'Spices',
  'Pantry',
];

const KG_PORTIONS: PortionOption[] = [
  { label: '250g', labelBn: '২৫০ গ্রাম', multiplier: 0.25 },
  { label: '500g', labelBn: '৫০০ গ্রাম', multiplier: 0.5 },
  { label: '1 kg', labelBn: '১ কেজি', multiplier: 1 },
  { label: '2 kg', labelBn: '২ কেজি', multiplier: 2 },
  { label: '5 kg', labelBn: '৫ কেজি', multiplier: 5 },
];

const LITER_PORTIONS: PortionOption[] = [
  { label: '500 ml', labelBn: '৫০০ মি.লি.', multiplier: 0.5 },
  { label: '1 L', labelBn: '১ লিটার', multiplier: 1 },
  { label: '2 L', labelBn: '২ লিটার', multiplier: 2 },
  { label: '5 L', labelBn: '৫ লিটার', multiplier: 5 },
];

const EGG_PORTIONS: PortionOption[] = [
  { label: '1 hali (4)', labelBn: '১ হালি (৪টি)', multiplier: 1 },
  { label: '2 hali (8)', labelBn: '২ হালি (৮টি)', multiplier: 2 },
  { label: '1 dozen (12)', labelBn: '১ ডজন (১২টি)', multiplier: 3 },
  { label: '1 tray (30)', labelBn: '১ ট্রে (৩০টি)', multiplier: 7.5 },
];

const SPICE_PORTIONS: PortionOption[] = [
  { label: '100g', labelBn: '১০০ গ্রাম', multiplier: 0.4 },
  { label: '250g', labelBn: '২৫০ গ্রাম', multiplier: 1 },
  { label: '500g', labelBn: '৫০০ গ্রাম', multiplier: 2 },
  { label: '1 kg', labelBn: '১ কেজি', multiplier: 4 },
];

interface BaseRateSeed {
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
  tip: string;
  tipBn: string;
  storageNote: string;
  storageNoteBn: string;
  history7d: number[];
  history30d: number[];
  portions: PortionOption[];
}

/**
 * Updated reference baseline rates (December 2026 refresh).
 * All existing local & imported product IDs are preserved so saved lists,
 * alerts, and community price reports remain connected.
 */
const BASE_RATES: BaseRateSeed[] = [
  {
    id: 'miniket-rice',
    product: 'Miniket Rice',
    banglaName: 'মিনিকেট চাল',
    variety: 'Medium grain · Standard',
    varietyBn: 'মাঝারি দানা · সাধারণ',
    category: 'Essentials',
    origin: 'local',
    unit: 'per kg',
    unitBn: 'প্রতি কেজি',
    unitShort: 'kg',
    unitShortBn: 'কেজি',
    price: 74,
    previousPrice: 77,
    tip: 'Check grain dryness and smell before buying a 5 kg bag; older stock cooks fluffier with less stickiness.',
    tipBn: '৫ কেজি বস্তা কেনার আগে চালের শুষ্কতা ও গন্ধ দেখে নিন; পুরনো চাল ঝরঝরে রান্না হয়।',
    storageNote: 'Keep in an airtight drum away from damp kitchen walls.',
    storageNoteBn: 'স্যাঁতসেঁতে জায়গা থেকে দূরে বায়ুরোধী ড্রামে সংরক্ষণ করুন।',
    history7d: [78, 78, 77, 76, 76, 77, 74],
    history30d: [80, 79, 78, 78, 77, 78, 77, 76, 77, 76, 77, 74],
    portions: KG_PORTIONS,
  },
  {
    id: 'nazirshail-rice',
    product: 'Nazirshail Rice',
    banglaName: 'নাজিরশাইল চাল',
    variety: 'Fine grain · Aged',
    varietyBn: 'চিকন দানা · পুরনো',
    category: 'Essentials',
    origin: 'local',
    unit: 'per kg',
    unitBn: 'প্রতি কেজি',
    unitShort: 'kg',
    unitShortBn: 'কেজি',
    price: 86,
    previousPrice: 88,
    tip: 'Slim, pearly grains indicate well-aged Nazirshail; buying 5 kg sacks trims ৳2–৳3 per kg.',
    tipBn: 'সরু ও চকচকে দানা ভালো নাজিরশাইলের লক্ষণ; ৫ কেজি বস্তায় কেজিতে ২–৩ টাকা সাশ্রয় হয়।',
    storageNote: 'Store with dried bay or neem leaves to prevent weevils.',
    storageNoteBn: 'পোকা থেকে বাঁচাতে শুকনো নিমপাতা বা তেজপাতা দিয়ে রাখুন।',
    history7d: [89, 88, 88, 87, 87, 88, 86],
    history30d: [90, 90, 89, 88, 88, 89, 88, 88, 87, 87, 88, 86],
    portions: KG_PORTIONS,
  },
  {
    id: 'masoor-dal',
    product: 'Red Lentil (Deshi)',
    banglaName: 'দেশি মসুর ডাল',
    variety: 'Small grain · Unpolished',
    varietyBn: 'ছোট দানা · আনপলিশড',
    category: 'Essentials',
    origin: 'local',
    unit: 'per kg',
    unitBn: 'প্রতি কেজি',
    unitShort: 'kg',
    unitShortBn: 'কেজি',
    price: 136,
    previousPrice: 132,
    tip: 'Deshi small lentils soften faster and yield thicker dal than larger imported red lentils.',
    tipBn: 'দেশি ছোট দানা ডাল দ্রুত সিদ্ধ হয় ও ঘন ডাল তৈরি হয়।',
    storageNote: 'Keep sealed in dry glass or thick plastic jars.',
    storageNoteBn: 'শুকনো কাঁচের বা মোটা প্লাস্টিকের বয়ামে মুখ বন্ধ করে রাখুন।',
    history7d: [130, 131, 132, 133, 134, 132, 136],
    history30d: [128, 129, 130, 131, 130, 132, 132, 133, 134, 133, 132, 136],
    portions: KG_PORTIONS,
  },
  {
    id: 'masoor-dal-imported',
    product: 'Red Lentil (Imported)',
    banglaName: 'মসুর ডাল (আমদানিকৃত)',
    variety: 'Large grain · Imported',
    varietyBn: 'বড় দানা · আমদানিকৃত',
    category: 'Essentials',
    origin: 'imported',
    unit: 'per kg',
    unitBn: 'প্রতি কেজি',
    unitShort: 'kg',
    unitShortBn: 'কেজি',
    price: 108,
    previousPrice: 112,
    tip: 'Large imported red lentils are budget-friendly for khichuri and thick everyday dals.',
    tipBn: 'আমদানিকৃত বড় দানার মসুর ডাল খিচুড়ি ও প্রতিদিনের ডালের জন্য সাশ্রয়ী।',
    storageNote: 'Keep in a dry airtight jar away from kitchen steam.',
    storageNoteBn: 'বাষ্প ও আর্দ্রতা থেকে দূরে বায়ুরোধী বয়ামে রাখুন।',
    history7d: [115, 114, 112, 112, 110, 112, 108],
    history30d: [118, 117, 116, 115, 114, 114, 112, 112, 111, 110, 112, 108],
    portions: KG_PORTIONS,
  },
  {
    id: 'soybean-oil',
    product: 'Soybean Oil',
    banglaName: 'সয়াবিন তেল',
    variety: 'Bottled · Refined (Imported)',
    varietyBn: 'বোতলজাত · পরিশোধিত',
    category: 'Pantry',
    origin: 'imported',
    unit: 'per liter',
    unitBn: 'প্রতি লিটার',
    unitShort: 'L',
    unitShortBn: 'লিটার',
    price: 179,
    previousPrice: 175,
    tip: 'Check the embossed MRP on the bottle neck; 5 L jars typically save ৳15–৳25 compared with single bottles.',
    tipBn: 'বোতলের গায়ে নির্ধারিত মূল্য দেখে নিন; ৫ লিটারের জারে ১৫–২৫ টাকা সাশ্রয় হয়।',
    storageNote: 'Keep capped away from direct stove heat.',
    storageNoteBn: 'চুলার সরাসরি তাপ থেকে দূরে মুখ বন্ধ করে রাখুন।',
    history7d: [175, 175, 175, 176, 176, 175, 179],
    history30d: [172, 172, 174, 175, 175, 175, 175, 176, 176, 177, 175, 179],
    portions: LITER_PORTIONS,
  },
  {
    id: 'mustard-oil',
    product: 'Mustard Oil',
    banglaName: 'সরিষার তেল',
    variety: 'Cold-pressed · Local',
    varietyBn: 'ঘানিভাঙা · দেশি',
    category: 'Pantry',
    origin: 'local',
    unit: 'per liter',
    unitBn: 'প্রতি লিটার',
    unitShort: 'L',
    unitShortBn: 'লিটার',
    price: 268,
    previousPrice: 260,
    tip: 'True ghani-pressed oil carries a sharp natural aroma and golden amber tint.',
    tipBn: 'খাঁটি ঘানিভাঙা সরিষার তেলে স্বাভাবিক ঝাঁঝ ও সোনালি রঙ থাকে।',
    storageNote: 'Store in dark glass bottles to preserve aroma.',
    storageNoteBn: 'গন্ধ অটুট রাখতে গাঢ় রঙের কাঁচের বোতলে সংরক্ষণ করুন।',
    history7d: [258, 260, 260, 262, 264, 260, 268],
    history30d: [252, 255, 256, 258, 258, 260, 260, 262, 264, 262, 260, 268],
    portions: LITER_PORTIONS,
  },
  {
    id: 'sugar-loose',
    product: 'White Sugar',
    banglaName: 'চিনি',
    variety: 'Loose · Refined (Imported)',
    varietyBn: 'খোলা · পরিশোধিত',
    category: 'Pantry',
    origin: 'imported',
    unit: 'per kg',
    unitBn: 'প্রতি কেজি',
    unitShort: 'kg',
    unitShortBn: 'কেজি',
    price: 122,
    previousPrice: 125,
    tip: 'Dry, free-flowing crystals indicate fresh stock that resists clumping.',
    tipBn: 'ঝরঝরে ও শুকনো দানা ভালো চিনির লক্ষণ, সহজে দলা বাঁধে না।',
    storageNote: 'Keep inside a tightly sealed container.',
    storageNoteBn: 'বর্ষায় আর্দ্রতা এড়াতে বায়ুরোধী পাত্রে রাখুন।',
    history7d: [128, 127, 126, 125, 124, 125, 122],
    history30d: [132, 130, 129, 128, 128, 127, 126, 125, 125, 124, 125, 122],
    portions: KG_PORTIONS,
  },
  {
    id: 'atta-flour',
    product: 'Whole Wheat Atta',
    banglaName: 'আটা',
    variety: 'Packaged · Imported wheat blend',
    varietyBn: 'প্যাকেটজাত · গম',
    category: 'Pantry',
    origin: 'imported',
    unit: 'per kg',
    unitBn: 'প্রতি কেজি',
    unitShort: 'kg',
    unitShortBn: 'কেজি',
    price: 55,
    previousPrice: 58,
    tip: 'Check the milling date on sealed packs; fresher atta makes softer rotis.',
    tipBn: 'প্যাকেটে উৎপাদনের তারিখ দেখে কিনুন; তাজা আটায় রুটি নরম হয়।',
    storageNote: 'Use within 6–8 weeks of opening.',
    storageNoteBn: 'খোলার পর ৬–৮ সপ্তাহের মধ্যে ব্যবহার করা ভালো।',
    history7d: [58, 58, 57, 57, 56, 58, 55],
    history30d: [60, 59, 59, 58, 58, 58, 57, 57, 56, 57, 58, 55],
    portions: KG_PORTIONS,
  },
  {
    id: 'brown-eggs',
    product: 'Farm Brown Eggs',
    banglaName: 'লাল ডিম',
    variety: 'Medium-large · Fresh batch',
    varietyBn: 'মাঝারি-বড় · তাজা',
    category: 'Dairy & Eggs',
    origin: 'local',
    unit: 'per hali (4 pcs)',
    unitBn: 'প্রতি হালি (৪টি)',
    unitShort: 'hali',
    unitShortBn: 'হালি',
    price: 48,
    previousPrice: 52,
    tip: 'Buying a 30-egg tray usually lowers the effective cost by ৳4–৳6 per hali.',
    tipBn: '৩০টি ডিমের ট্রে একসাথে কিনলে হালিতে ৪–৬ টাকা পর্যন্ত সাশ্রয় হয়।',
    storageNote: 'Keep pointed-end down inside the refrigerator.',
    storageNoteBn: 'ফ্রিজে ডিমের সরু দিক নিচে রেখে সংরক্ষণ করুন।',
    history7d: [54, 53, 52, 52, 50, 52, 48],
    history30d: [56, 55, 54, 54, 53, 52, 52, 51, 50, 51, 52, 48],
    portions: EGG_PORTIONS,
  },
  {
    id: 'liquid-milk',
    product: 'Full Cream Milk',
    banglaName: 'তরল দুধ',
    variety: 'Pasteurized · Chilled',
    varietyBn: 'পাস্তুরিত · ঠান্ডা',
    category: 'Dairy & Eggs',
    origin: 'local',
    unit: 'per liter',
    unitBn: 'প্রতি লিটার',
    unitShort: 'L',
    unitShortBn: 'লিটার',
    price: 98,
    previousPrice: 95,
    tip: 'Always check the chill date and ensure the pouch feels properly cold.',
    tipBn: 'মেয়াদের তারিখ ও প্যাকেটটি ঠান্ডা আছে কিনা তা নিশ্চিত হয়ে নিন।',
    storageNote: 'Boil promptly after opening and refrigerate within 1 hour.',
    storageNoteBn: 'খোলার পর দ্রুত জ্বাল দিয়ে ঠান্ডা করে ফ্রিজে রাখুন।',
    history7d: [95, 95, 95, 96, 96, 95, 98],
    history30d: [92, 92, 94, 95, 95, 95, 95, 96, 96, 96, 95, 98],
    portions: LITER_PORTIONS,
  },
  {
    id: 'local-onion',
    product: 'Local Onion (Deshi)',
    banglaName: 'দেশি পেঁয়াজ',
    variety: 'Dry bulb · Medium',
    varietyBn: 'শুকনো · মাঝারি',
    category: 'Spices',
    origin: 'local',
    unit: 'per kg',
    unitBn: 'প্রতি কেজি',
    unitShort: 'kg',
    unitShortBn: 'কেজি',
    price: 72,
    previousPrice: 78,
    tip: 'Choose firm bulbs with tight papery skin and no soft necks.',
    tipBn: 'শক্ত ও শুকনো খোসাযুক্ত পেঁয়াজ বাছাই করুন; নরম গোড়া এড়িয়ে চলুন।',
    storageNote: 'Store in an open mesh basket with good airflow.',
    storageNoteBn: 'পলিথিনে না রেখে খোলা ঝুড়িতে বাতাস চলাচল করে এমন জায়গায় রাখুন।',
    history7d: [84, 82, 80, 78, 76, 78, 72],
    history30d: [96, 94, 90, 88, 86, 84, 82, 80, 78, 76, 78, 72],
    portions: KG_PORTIONS,
  },
  {
    id: 'onion-imported',
    product: 'Onion (Imported)',
    banglaName: 'পেঁয়াজ (আমদানিকৃত)',
    variety: 'Large bulb · Imported',
    varietyBn: 'বড় দানা · আমদানিকৃত',
    category: 'Spices',
    origin: 'imported',
    unit: 'per kg',
    unitBn: 'প্রতি কেজি',
    unitShort: 'kg',
    unitShortBn: 'কেজি',
    price: 62,
    previousPrice: 66,
    tip: 'Imported large onions cook down quickly for curries and keep costs lower than deshi bulbs.',
    tipBn: 'আমদানিকৃত বড় পেঁয়াজ দেশি পেঁয়াজের চেয়ে সাশ্রয়ী ও ঝোল রান্নায় সুবিধাজনক।',
    storageNote: 'Spread in a dry ventilated basket and avoid moisture.',
    storageNoteBn: 'আর্দ্রতা এড়িয়ে শুকনো ও খোলা ঝুড়িতে রাখুন।',
    history7d: [70, 68, 68, 66, 65, 66, 62],
    history30d: [78, 76, 74, 72, 71, 70, 68, 68, 66, 65, 66, 62],
    portions: KG_PORTIONS,
  },
  {
    id: 'potato',
    product: 'Potato (Diamond)',
    banglaName: 'আলু',
    variety: 'New harvest · Firm skin',
    varietyBn: 'নতুন আলু · ডায়মন্ড',
    category: 'Vegetables',
    origin: 'local',
    unit: 'per kg',
    unitBn: 'প্রতি কেজি',
    unitShort: 'kg',
    unitShortBn: 'কেজি',
    price: 32,
    previousPrice: 36,
    tip: 'Fresh winter harvest lowers potato rates; pick smooth, firm potatoes without green patches.',
    tipBn: 'নতুন মৌসুমি আলু বাজারে এসেছে; সবুজ দাগমুক্ত শক্ত আলু বাছাই করুন।',
    storageNote: 'Keep in a dark, ventilated crate away from onions.',
    storageNoteBn: 'পেঁয়াজ থেকে আলাদা রেখে অন্ধকার ও বাতাসযুক্ত পাত্রে সংরক্ষণ করুন।',
    history7d: [40, 39, 38, 36, 35, 36, 32],
    history30d: [48, 46, 44, 42, 41, 40, 39, 38, 36, 35, 36, 32],
    portions: KG_PORTIONS,
  },
  {
    id: 'green-chili',
    product: 'Green Chili',
    banglaName: 'কাঁচা মরিচ',
    variety: 'Local · Fresh stem',
    varietyBn: 'দেশি · তাজা বোঁটা',
    category: 'Spices',
    origin: 'local',
    unit: 'per kg',
    unitBn: 'প্রতি কেজি',
    unitShort: 'kg',
    unitShortBn: 'কেজি',
    price: 108,
    previousPrice: 118,
    tip: 'Steady winter supplies bring fresher chilies; buying 250g keeps heat and crispness sharp.',
    tipBn: 'শীতের সরবরাহ বাড়ায় দাম কিছুটা কমেছে; প্রয়োজনে ২৫০ গ্রাম করে কিনুন।',
    storageNote: 'Remove stems, dry fully, and wrap in paper towel inside a fridge box.',
    storageNoteBn: 'বোঁটা ফেলে শুকিয়ে টিস্যু পেপারে মুড়িয়ে ফ্রিজে রাখুন।',
    history7d: [124, 122, 120, 118, 114, 118, 108],
    history30d: [130, 128, 125, 122, 124, 122, 120, 118, 115, 114, 118, 108],
    portions: KG_PORTIONS,
  },
  {
    id: 'tomato',
    product: 'Ripe Tomato',
    banglaName: 'টমেটো',
    variety: 'Winter peak · Local farm',
    varietyBn: 'শীতকালীন · দেশি ক্ষেতের',
    category: 'Vegetables',
    origin: 'local',
    unit: 'per kg',
    unitBn: 'প্রতি কেজি',
    unitShort: 'kg',
    unitShortBn: 'কেজি',
    price: 45,
    previousPrice: 52,
    tip: 'Peak winter arrivals bring thick-fleshed tomatoes ideal for salads, chutneys, and freezing.',
    tipBn: 'শীতের পাকা টমেটো সালাদ, ভর্তা ও সসের জন্য দারুণ এবং দামও কম।',
    storageNote: 'Keep half-ripe tomatoes on the counter and chill fully ripe ones.',
    storageNoteBn: 'আধাপাকা টমেটো বাইরে ও পুরো পাকাগুলো ফ্রিজে রাখুন।',
    history7d: [60, 58, 55, 52, 50, 52, 45],
    history30d: [80, 76, 72, 68, 64, 60, 58, 55, 52, 50, 52, 45],
    portions: KG_PORTIONS,
  },
  {
    id: 'garlic-local',
    product: 'Garlic (Local)',
    banglaName: 'দেশি রসুন',
    variety: 'Small clove · Aromatic',
    varietyBn: 'ছোট কোয়া · সুগন্ধি',
    category: 'Spices',
    origin: 'local',
    unit: 'per kg',
    unitBn: 'প্রতি কেজি',
    unitShort: 'kg',
    unitShortBn: 'কেজি',
    price: 215,
    previousPrice: 210,
    tip: 'Local small cloves deliver stronger aroma for curries and bhartas than large imports.',
    tipBn: 'দেশি রসুনের ছোট কোয়ায় রান্না ও ভর্তায় বেশি ঘ্রাণ হয়।',
    storageNote: 'Store unpeeled in a breathable basket at room temperature.',
    storageNoteBn: 'খোসাসহ খোলা ঝুড়িতে সাধারণ তাপমাত্রায় রাখুন।',
    history7d: [204, 206, 208, 210, 212, 210, 215],
    history30d: [196, 198, 200, 202, 204, 206, 208, 208, 210, 212, 210, 215],
    portions: KG_PORTIONS,
  },
  {
    id: 'garlic-imported',
    product: 'Garlic (Imported)',
    banglaName: 'রসুন (আমদানিকৃত)',
    variety: 'Large clove · Imported',
    varietyBn: 'বড় কোয়া · আমদানিকৃত',
    category: 'Spices',
    origin: 'imported',
    unit: 'per kg',
    unitBn: 'প্রতি কেজি',
    unitShort: 'kg',
    unitShortBn: 'কেজি',
    price: 228,
    previousPrice: 220,
    tip: 'Large imported cloves peel fast and work well for batch pastes and stir-fries.',
    tipBn: 'বড় কোয়ার আমদানিকৃত রসুন সহজে খোসা ছাড়ানো যায় ও বাটার জন্য ভালো।',
    storageNote: 'Keep bulbs dry and uncovered in a cool pantry rack.',
    storageNoteBn: 'ঠান্ডা ও শুকনো জায়গায় খোলা পাত্রে সংরক্ষণ করুন।',
    history7d: [215, 216, 218, 220, 222, 220, 228],
    history30d: [205, 208, 210, 212, 214, 215, 216, 218, 220, 222, 220, 228],
    portions: KG_PORTIONS,
  },
  {
    id: 'ginger',
    product: 'Ginger (Fresh)',
    banglaName: 'আদা',
    variety: 'Washed · Firm root',
    varietyBn: 'ধোয়া · শক্ত শিকড়',
    category: 'Spices',
    origin: 'local',
    unit: 'per kg',
    unitBn: 'প্রতি কেজি',
    unitShort: 'kg',
    unitShortBn: 'কেজি',
    price: 176,
    previousPrice: 185,
    tip: 'Pick plump roots with thin skin and juicy yellow flesh without dry fibers.',
    tipBn: 'পাতলা খোসা ও রসালো হলুদ ভেতরের আদা বাছাই করুন।',
    storageNote: 'Refrigerate unwashed inside a perforated paper bag.',
    storageNoteBn: 'না ধুয়ে ছিদ্রযুক্ত কাগজের ব্যাগে ফ্রিজে সংরক্ষণ করুন।',
    history7d: [190, 188, 186, 185, 182, 185, 176],
    history30d: [204, 200, 198, 195, 192, 190, 188, 186, 185, 182, 185, 176],
    portions: KG_PORTIONS,
  },
  {
    id: 'cumin-seeds',
    product: 'Cumin Seeds (Imported)',
    banglaName: 'জিরা (আমদানিকৃত)',
    variety: 'Whole seed · Aromatic',
    varietyBn: 'আস্ত জিরা · আমদানিকৃত',
    category: 'Spices',
    origin: 'imported',
    unit: 'per 250g',
    unitBn: 'প্রতি ২৫০ গ্রাম',
    unitShort: '250g',
    unitShortBn: '২৫০ গ্রাম',
    price: 195,
    previousPrice: 205,
    tip: 'Rub a pinch between your palms — fresh imported cumin releases a warm earthy scent.',
    tipBn: 'হাতে ঘষে ঘ্রাণ নিন — ভালো আমদানিকৃত জিরায় তীব্র সুগন্ধ থাকে।',
    storageNote: 'Store whole in an airtight glass jar away from heat.',
    storageNoteBn: 'তাপ থেকে দূরে বায়ুরোধী কাঁচের বয়ামে আস্ত সংরক্ষণ করুন।',
    history7d: [212, 210, 208, 205, 202, 205, 195],
    history30d: [228, 224, 220, 218, 215, 212, 210, 208, 205, 202, 205, 195],
    portions: SPICE_PORTIONS,
  },
  {
    id: 'eggplant',
    product: 'Eggplant (Long)',
    banglaName: 'লম্বা বেগুন',
    variety: 'Glossy · Tender',
    varietyBn: 'চকচকে · কচি',
    category: 'Vegetables',
    origin: 'local',
    unit: 'per kg',
    unitBn: 'প্রতি কেজি',
    unitShort: 'kg',
    unitShortBn: 'কেজি',
    price: 54,
    previousPrice: 60,
    tip: 'Lighter eggplants for their size usually hold fewer bitter seeds inside.',
    tipBn: 'ওজনে হালকা বেগুনে সাধারণত বীজ কম ও স্বাদ মিষ্টি হয়।',
    storageNote: 'Best cooked within 2–3 days before skins soften.',
    storageNoteBn: 'খোসা নরম হওয়ার আগে ২–৩ দিনের মধ্যে রান্না করা ভালো।',
    history7d: [64, 62, 60, 60, 58, 60, 54],
    history30d: [74, 72, 70, 68, 66, 64, 62, 60, 60, 58, 60, 54],
    portions: KG_PORTIONS,
  },
  {
    id: 'cabbage',
    product: 'Cabbage',
    banglaName: 'বাঁধাকপি',
    variety: 'Whole head · Compact',
    varietyBn: 'গোটা · আঁটসাঁট',
    category: 'Vegetables',
    origin: 'local',
    unit: 'per piece',
    unitBn: 'প্রতি পিস',
    unitShort: 'pc',
    unitShortBn: 'পিস',
    price: 34,
    previousPrice: 38,
    tip: 'Pick tightly packed heads with crisp outer green leaves.',
    tipBn: 'আঁটসাঁট ও সবুজ তাজা পাতাসহ বাঁধাকপি বাছাই করুন।',
    storageNote: 'Stays crisp up to 10 days wrapped loosely in the crisper.',
    storageNoteBn: 'ফ্রিজের সবজি বক্সে আলগাভাবে মুড়িয়ে রাখলে ১০ দিন সতেজ থাকে।',
    history7d: [42, 40, 39, 38, 36, 38, 34],
    history30d: [50, 48, 46, 44, 42, 40, 39, 38, 38, 36, 38, 34],
    portions: [
      { label: '1 pc', labelBn: '১ পিস', multiplier: 1 },
      { label: '2 pcs', labelBn: '২ পিস', multiplier: 2 },
      { label: '3 pcs', labelBn: '৩ পিস', multiplier: 3 },
    ],
  },
  {
    id: 'broiler-chicken',
    product: 'Broiler Chicken',
    banglaName: 'ব্রয়লার মুরগি',
    variety: 'Live weight · Whole',
    varietyBn: 'জীবন্ত ওজন · গোটা',
    category: 'Fish & Meat',
    origin: 'local',
    unit: 'per kg',
    unitBn: 'প্রতি কেজি',
    unitShort: 'kg',
    unitShortBn: 'কেজি',
    price: 188,
    previousPrice: 195,
    tip: 'Mid-sized birds (1.4–1.8 kg) give more tender meat per taka.',
    tipBn: '১.৪–১.৮ কেজি ওজনের মুরগির মাংস বেশি নরম ও সুস্বাদু হয়।',
    storageNote: 'Cook the same day or freeze in portioned bags.',
    storageNoteBn: 'একই দিনে রান্না করুন অথবা ছোট প্যাকেটে ডিপ ফ্রিজে রাখুন।',
    history7d: [204, 202, 200, 196, 195, 195, 188],
    history30d: [212, 210, 208, 205, 204, 202, 200, 198, 196, 195, 195, 188],
    portions: KG_PORTIONS,
  },
  {
    id: 'sonali-chicken',
    product: 'Sonali Chicken',
    banglaName: 'সোনালি মুরগি',
    variety: 'Live weight · Local hybrid',
    varietyBn: 'জীবন্ত ওজন · সোনালি',
    category: 'Fish & Meat',
    origin: 'local',
    unit: 'per kg',
    unitBn: 'প্রতি কেজি',
    unitShort: 'kg',
    unitShortBn: 'কেজি',
    price: 308,
    previousPrice: 315,
    tip: 'Firmer texture closer to deshi chicken — great for roasts and curries.',
    tipBn: 'দেশি মুরগির কাছাকাছি স্বাদ হওয়ায় রোস্ট ও ঝোলের জন্য চমৎকার।',
    storageNote: 'Freeze cleaned cuts up to 3 weeks for best texture.',
    storageNoteBn: 'পরিষ্কার করে ৩ সপ্তাহ পর্যন্ত ডিপ ফ্রিজে ভালো থাকে।',
    history7d: [320, 318, 316, 315, 312, 315, 308],
    history30d: [325, 322, 320, 318, 318, 316, 315, 315, 314, 312, 315, 308],
    portions: KG_PORTIONS,
  },
  {
    id: 'beef',
    product: 'Beef (Bone-in)',
    banglaName: 'গরুর মাংস',
    variety: 'Standard cut · Fresh morning',
    varietyBn: 'হাড়সহ সাধারণ কাট · তাজা',
    category: 'Fish & Meat',
    origin: 'local',
    unit: 'per kg',
    unitBn: 'প্রতি কেজি',
    unitShort: 'kg',
    unitShortBn: 'কেজি',
    price: 750,
    previousPrice: 760,
    tip: 'Bright red lean meat with pale firm fat indicates fresh morning slaughter.',
    tipBn: 'উজ্জ্বল লাল মাংস ও হালকা সাদাটে শক্ত চর্বি তাজা মাংসের লক্ষণ।',
    storageNote: 'Split into 500g meal packs before freezing.',
    storageNoteBn: 'বারবার না গলানোর জন্য ৫০০ গ্রাম করে আলাদা প্যাকেটে সংরক্ষণ করুন।',
    history7d: [765, 760, 760, 760, 755, 760, 750],
    history30d: [770, 765, 765, 760, 760, 760, 760, 755, 755, 755, 760, 750],
    portions: KG_PORTIONS,
  },
  {
    id: 'rui-fish',
    product: 'Rui Fish',
    banglaName: 'রুই মাছ',
    variety: 'Freshwater · 1.5–2 kg fish',
    varietyBn: 'মিঠা পানির · ১.৫–২ কেজি',
    category: 'Fish & Meat',
    origin: 'local',
    unit: 'per kg',
    unitBn: 'প্রতি কেজি',
    unitShort: 'kg',
    unitShortBn: 'কেজি',
    price: 365,
    previousPrice: 380,
    tip: 'Bright red gills, clear eyes, and firm flesh confirm fresh catch.',
    tipBn: 'লাল কানকো, স্বচ্ছ চোখ ও শক্ত শরীর তাজা মাছ চেনার সহজ উপায়।',
    storageNote: 'Rub lightly with turmeric and salt if chilling overnight.',
    storageNoteBn: 'রাতে ফ্রিজে রাখতে হলে হালকা হলুদ ও লবণ মাখিয়ে রাখুন।',
    history7d: [390, 385, 380, 380, 375, 380, 365],
    history30d: [405, 400, 395, 392, 390, 385, 385, 380, 378, 375, 380, 365],
    portions: KG_PORTIONS,
  },
  {
    id: 'pangash-fish',
    product: 'Pangash Fish',
    banglaName: 'পাঙ্গাস মাছ',
    variety: 'Farmed · Everyday value',
    varietyBn: 'চাষের · সাশ্রয়ী',
    category: 'Fish & Meat',
    origin: 'local',
    unit: 'per kg',
    unitBn: 'প্রতি কেজি',
    unitShort: 'kg',
    unitShortBn: 'কেজি',
    price: 198,
    previousPrice: 205,
    tip: 'A budget-friendly protein source; washing with lemon removes earthy odor.',
    tipBn: 'লেবুর রস ও লবণ দিয়ে ধুলে গন্ধ দূর হয় এবং স্বাদ বাড়ে।',
    storageNote: 'Store gutted and sliced in airtight freezer bags.',
    storageNoteBn: 'কেটে ধুয়ে এয়ারটাইট ব্যাগে ডিপ ফ্রিজে সংরক্ষণ করুন।',
    history7d: [210, 208, 206, 205, 202, 205, 198],
    history30d: [218, 215, 214, 212, 210, 208, 208, 206, 205, 202, 205, 198],
    portions: KG_PORTIONS,
  },
  {
    id: 'turmeric-powder',
    product: 'Turmeric Powder',
    banglaName: 'হলুদের গুঁড়া',
    variety: 'Packaged · Pure ground',
    varietyBn: 'প্যাকেটজাত · খাঁটি',
    category: 'Spices',
    origin: 'local',
    unit: 'per 500g',
    unitBn: 'প্রতি ৫০০ গ্রাম',
    unitShort: '500g',
    unitShortBn: '৫০০ গ্রাম',
    price: 200,
    previousPrice: 195,
    tip: 'Choose sealed packs from trusted mills for pure earthy aroma.',
    tipBn: 'বিশ্বস্ত মিলের সিল করা প্যাকেট কিনলে খাঁটি ঘ্রাণ ও রঙ পাওয়া যায়।',
    storageNote: 'Always use a dry spoon and keep tightly sealed.',
    storageNoteBn: 'সবসময় শুকনো চামচ ব্যবহার করুন এবং মুখ ভালোভাবে বন্ধ রাখুন।',
    history7d: [195, 195, 195, 195, 198, 195, 200],
    history30d: [192, 192, 194, 195, 195, 195, 195, 196, 198, 198, 195, 200],
    portions: [
      { label: '250g', labelBn: '২৫০ গ্রাম', multiplier: 0.5 },
      { label: '500g', labelBn: '৫০০ গ্রাম', multiplier: 1 },
      { label: '1 kg', labelBn: '১ কেজি', multiplier: 2 },
    ],
  },
  {
    id: 'iodized-salt',
    product: 'Iodized Salt',
    banglaName: 'আয়োডিনযুক্ত লবণ',
    variety: 'Vacuum refined · Pack',
    varietyBn: 'প্যাকেটজাত · পরিশোধিত',
    category: 'Pantry',
    origin: 'local',
    unit: 'per kg',
    unitBn: 'প্রতি কেজি',
    unitShort: 'kg',
    unitShortBn: 'কেজি',
    price: 40,
    previousPrice: 42,
    tip: 'Confirm the iodized mark and intact seal; prices stay consistent across markets.',
    tipBn: 'আয়োডিন চিহ্ন ও সিল ঠিক আছে কিনা দেখে নিন; দাম প্রায় সব বাজারে সমান।',
    storageNote: 'Keep inside a ceramic or airtight container.',
    storageNoteBn: 'গলে যাওয়া রোধে বায়ুরোধী পাত্রে রাখুন।',
    history7d: [42, 42, 42, 42, 40, 42, 40],
    history30d: [42, 42, 42, 42, 42, 42, 42, 42, 40, 40, 42, 40],
    portions: [
      { label: '500g', labelBn: '৫০০ গ্রাম', multiplier: 0.5 },
      { label: '1 kg', labelBn: '১ কেজি', multiplier: 1 },
      { label: '2 kg', labelBn: '২ কেজি', multiplier: 2 },
    ],
  },
];

/**
 * Generates a fresh reference rate snapshot replacing old product rates
 * while preserving every local and imported product ID in the catalog.
 */
export function generateRateSnapshot(previousVersion = 0): RateSnapshot {
  const overrides: RateSnapshot['overrides'] = {};

  for (const seed of BASE_RATES) {
    // Realistic market movement: ±2% to ±8% around refreshed baseline
    const deltaPct = (Math.random() - 0.5) * 0.14;
    const nextPrice = Math.max(10, Math.round(seed.price * (1 + deltaPct)));
    const prevPrice = seed.price;

    const history7d = [
      ...seed.history7d.slice(1, -1),
      prevPrice,
      nextPrice,
    ];
    const history30d = [
      ...seed.history30d.slice(1, -1),
      prevPrice,
      nextPrice,
    ];

    overrides[seed.id] = {
      price: nextPrice,
      previousPrice: prevPrice,
      history7d,
      history30d,
    };
  }

  return {
    version: previousVersion + 1,
    generatedAtMs: Date.now(),
    overrides,
  };
}

export interface CatalogSeedSummary {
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
  basePreviousPrice: number;
  stockQty?: number;
  active: boolean;
  isCustom: boolean;
}

function defaultPortionsForUnit(unitShort: string): PortionOption[] {
  const lower = unitShort.toLowerCase();
  if (lower === 'l' || lower === 'liter') return LITER_PORTIONS;
  if (lower === 'hali') return EGG_PORTIONS;
  if (lower === '250g' || lower === '100g') return SPICE_PORTIONS;
  if (lower === 'pc' || lower === 'piece') {
    return [
      { label: '1 pc', labelBn: '১ পিস', multiplier: 1 },
      { label: '2 pcs', labelBn: '২ পিস', multiplier: 2 },
      { label: '5 pcs', labelBn: '৫ পিস', multiplier: 5 },
    ];
  }
  return KG_PORTIONS;
}

function resolveMergedBaseSeeds(catalogOverrides?: CatalogProductOverride[] | null): Array<
  BaseRateSeed & { stockQty?: number; active: boolean; isCustom: boolean }
> {
  const overrideMap = new Map<string, CatalogProductOverride>();
  if (catalogOverrides) {
    for (const ov of catalogOverrides) {
      overrideMap.set(ov.id, ov);
    }
  }

  const merged: Array<BaseRateSeed & { stockQty?: number; active: boolean; isCustom: boolean }> =
    BASE_RATES.map((seed) => {
      const ov = overrideMap.get(seed.id);
      if (!ov) {
        return { ...seed, active: true, isCustom: false };
      }
      overrideMap.delete(seed.id);
      return {
        ...seed,
        product: ov.product,
        banglaName: ov.banglaName,
        variety: ov.variety || seed.variety,
        varietyBn: ov.varietyBn || seed.varietyBn,
        category: ov.category,
        origin: ov.origin,
        unit: ov.unit,
        unitBn: ov.unitBn,
        unitShort: ov.unitShort,
        unitShortBn: ov.unitShortBn,
        price: ov.basePrice,
        stockQty: ov.stockQty,
        active: ov.active,
        isCustom: false,
      };
    });

  // Append newly created custom SKUs
  for (const ov of overrideMap.values()) {
    const p = Math.max(1, Math.round(ov.basePrice));
    merged.push({
      id: ov.id,
      product: ov.product,
      banglaName: ov.banglaName,
      variety: ov.variety || 'Standard grade',
      varietyBn: ov.varietyBn || 'সাধারণ মান',
      category: ov.category,
      origin: ov.origin,
      unit: ov.unit,
      unitBn: ov.unitBn,
      unitShort: ov.unitShort,
      unitShortBn: ov.unitShortBn,
      price: p,
      previousPrice: p,
      tip: 'Official catalog product managed via Price Desk.',
      tipBn: 'দর ডেস্ক থেকে পরিচালিত অফিশিয়াল তালিকাভুক্ত পণ্য।',
      storageNote: 'Store in a cool, dry place according to product type.',
      storageNoteBn: 'পণ্যের ধরন অনুযায়ী শুষ্ক ও ঠান্ডা স্থানে সংরক্ষণ করুন।',
      history7d: [p, p, p, p, p, p, p],
      history30d: [p, p, p, p, p, p, p, p, p, p, p, p],
      portions: defaultPortionsForUnit(ov.unitShort),
      stockQty: ov.stockQty,
      active: ov.active,
      isCustom: true,
    });
  }

  return merged;
}

export function getBaseCatalogSeeds(catalogOverrides?: CatalogProductOverride[] | null): CatalogSeedSummary[] {
  return resolveMergedBaseSeeds(catalogOverrides).map((seed) => ({
    id: seed.id,
    product: seed.product,
    banglaName: seed.banglaName,
    variety: seed.variety,
    varietyBn: seed.varietyBn,
    category: seed.category,
    origin: seed.origin,
    unit: seed.unit,
    unitBn: seed.unitBn,
    unitShort: seed.unitShort,
    unitShortBn: seed.unitShortBn,
    basePrice: seed.price,
    basePreviousPrice: seed.previousPrice,
    stockQty: seed.stockQty,
    active: seed.active,
    isCustom: seed.isCustom,
  }));
}

export function buildRatesForCity(
  cityId: CityId,
  liveReports: PriceReport[],
  snapshot?: RateSnapshot | null,
  publishedSheet?: PublishedPriceSheet | null,
  catalogOverrides?: CatalogProductOverride[] | null,
  publishedHistory?: DailyPriceHistoryPoint[] | null
): MarketRate[] {
  const city = getCityById(cityId);
  const sortedHistory = publishedHistory
    ? [...publishedHistory].sort((a, b) => a.dateKey.localeCompare(b.dateKey))
    : [];

  return resolveMergedBaseSeeds(catalogOverrides)
    .filter((seed) => seed.active)
    .map((seed) => {
      const published = publishedSheet?.prices?.[seed.id];
      const override = snapshot?.overrides?.[seed.id];
      const basePrice = published
        ? published.retail
        : override
          ? override.price
          : seed.price;
      const basePrev = published
        ? published.previousRetail
        : override
          ? override.previousPrice
          : seed.previousPrice;

      // Real published daily points for this SKU (chronological ascending)
      const realPoints = sortedHistory
        .map((pt) => pt.prices[seed.id])
        .filter((val): val is number => typeof val === 'number' && Number.isFinite(val) && val > 0);

      const rawHistory7d = override ? override.history7d : seed.history7d;
      const rawHistory30d = override ? override.history30d : seed.history30d;

      const baseHistory7d =
        realPoints.length > 0
          ? [...rawHistory7d.slice(0, Math.max(0, 7 - realPoints.length)), ...realPoints.slice(-7)]
          : rawHistory7d;
      const baseHistory30d =
        realPoints.length > 0
          ? [...rawHistory30d.slice(0, Math.max(0, 12 - realPoints.length)), ...realPoints.slice(-12)]
          : rawHistory30d;

      const cityBase = Math.max(5, Math.round(basePrice * city.multiplier));
      const cityPrev = Math.max(5, Math.round(basePrev * city.multiplier));

      const itemReports = liveReports.filter(
        (r) => r.status === 'active' && r.cityId === cityId && r.productId === seed.id
      );

      const marketPrices: MarketPrice[] = city.markets.map((m) => {
        const mReports = itemReports
          .filter((r) => r.marketId === m.id)
          .sort((a, b) => b.createdAtMs - a.createdAtMs);
        const baseline = Math.max(5, Math.round(cityBase * (1 + m.relativePercent / 100)));

        if (mReports.length > 0) {
          const latest = mReports[0];
          return {
            marketId: m.id,
            marketName: m.name,
            marketBanglaName: m.banglaName,
            area: m.area,
            price: Math.round(latest.price),
            isLive: true,
            confirmCount: latest.confirmCount,
          };
        }

        return {
          marketId: m.id,
          marketName: m.name,
          marketBanglaName: m.banglaName,
          area: m.area,
          price: baseline,
          isLive: false,
        };
      });

      const minPrice = Math.min(...marketPrices.map((mp) => mp.price));
      const maxPrice = Math.max(...marketPrices.map((mp) => mp.price));

      // If live reports exist, reflect weighted recent average; otherwise city baseline
      const effectivePrice =
        itemReports.length > 0
          ? Math.round(
              marketPrices.reduce((sum, mp) => sum + mp.price, 0) / marketPrices.length
            )
          : cityBase;

      const cheapest = marketPrices.reduce(
        (best, curr) => (curr.price < best.price ? curr : best),
        marketPrices[0]
      );

      const history7d = baseHistory7d.map((p) => Math.max(5, Math.round(p * city.multiplier)));
      history7d[history7d.length - 1] = effectivePrice;

      const history30d = baseHistory30d.map((p) => Math.max(5, Math.round(p * city.multiplier)));
      history30d[history30d.length - 1] = effectivePrice;

      const latestReportAt =
        itemReports.length > 0
          ? Math.max(...itemReports.map((r) => r.createdAtMs))
          : undefined;

      return {
        ...seed,
        price: effectivePrice,
        previousPrice: cityPrev,
        minPrice,
        maxPrice,
        market: cheapest.marketName,
        marketBangla: cheapest.marketBanglaName,
        updatedLabel:
          itemReports.length > 0
            ? 'Live report'
            : published
              ? 'Official daily sheet'
              : 'Updated reference rate',
        history7d,
        history30d,
        marketPrices,
        liveReportCount: itemReports.length,
        latestReportAt,
        publishedHistoryDays: realPoints.length > 0 ? realPoints.length : undefined,
      };
    });
}
