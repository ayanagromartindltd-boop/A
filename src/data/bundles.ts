import type { Language } from '../types/market';

export interface BundleEntry {
  productId: string;
  qty: number;
}

export interface BazarBundle {
  id: string;
  name: string;
  nameBn: string;
  subtitle: string;
  subtitleBn: string;
  entries: BundleEntry[];
}

export const BAZAR_BUNDLES: BazarBundle[] = [
  {
    id: 'weekly-essentials',
    name: 'Weekly Essentials',
    nameBn: 'সাপ্তাহিক নিত্যপ্রয়োজনীয়',
    subtitle: 'Core rice, dal, oil, eggs, onion & potato',
    subtitleBn: 'চাল, ডাল, তেল, ডিম, পেঁয়াজ ও আলু',
    entries: [
      { productId: 'miniket-rice', qty: 2 },
      { productId: 'masoor-dal', qty: 1 },
      { productId: 'soybean-oil', qty: 1 },
      { productId: 'brown-eggs', qty: 1 },
      { productId: 'local-onion', qty: 1 },
      { productId: 'potato', qty: 2 },
    ],
  },
  {
    id: 'curry-masala-kit',
    name: 'Curry & Masala Kit',
    nameBn: 'মসলা ও রান্না প্যাক',
    subtitle: 'Onion, garlic, ginger, chili, turmeric & cumin',
    subtitleBn: 'পেঁয়াজ, রসুন, আদা, মরিচ, হলুদ ও জিরা',
    entries: [
      { productId: 'local-onion', qty: 1 },
      { productId: 'garlic-local', qty: 0.5 },
      { productId: 'ginger', qty: 0.5 },
      { productId: 'green-chili', qty: 0.25 },
      { productId: 'turmeric-powder', qty: 1 },
      { productId: 'cumin-seeds', qty: 1 },
    ],
  },
  {
    id: 'family-protein-pack',
    name: 'Protein & Family Pack',
    nameBn: 'মাছ, মাংস ও প্রোটিন',
    subtitle: 'Chicken, Rui fish, eggs & fresh milk',
    subtitleBn: 'মুরগি, রুই মাছ, ডিম ও তরল দুধ',
    entries: [
      { productId: 'broiler-chicken', qty: 1.5 },
      { productId: 'rui-fish', qty: 1 },
      { productId: 'brown-eggs', qty: 2 },
      { productId: 'liquid-milk', qty: 1 },
    ],
  },
  {
    id: 'winter-veg-basket',
    name: 'Fresh Veg Basket',
    nameBn: 'তাজা সবজি ঝুড়ি',
    subtitle: 'Potato, tomato, eggplant, cabbage & chili',
    subtitleBn: 'আলু, টমেটো, বেগুন, বাঁধাকপি ও মরিচ',
    entries: [
      { productId: 'potato', qty: 2 },
      { productId: 'tomato', qty: 1 },
      { productId: 'eggplant', qty: 1 },
      { productId: 'cabbage', qty: 1 },
      { productId: 'green-chili', qty: 0.25 },
    ],
  },
];

export function getBundleTitle(bundle: BazarBundle, lang: Language): string {
  return lang === 'bn' ? bundle.nameBn : bundle.name;
}

export function getBundleSubtitle(bundle: BazarBundle, lang: Language): string {
  return lang === 'bn' ? bundle.subtitleBn : bundle.subtitle;
}
