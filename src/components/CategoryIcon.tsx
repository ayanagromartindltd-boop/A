import {
  Carrot,
  Egg,
  Fish,
  Flame,
  Package,
  Wheat,
} from 'lucide-react';
import type { RateCategory } from '../types/market';

interface CategoryIconProps {
  category: RateCategory;
  className?: string;
}

export function CategoryIcon({ category, className = 'h-4 w-4' }: CategoryIconProps) {
  switch (category) {
    case 'Essentials':
      return <Wheat className={className} aria-hidden="true" />;
    case 'Vegetables':
      return <Carrot className={className} aria-hidden="true" />;
    case 'Fish & Meat':
      return <Fish className={className} aria-hidden="true" />;
    case 'Dairy & Eggs':
      return <Egg className={className} aria-hidden="true" />;
    case 'Spices':
      return <Flame className={className} aria-hidden="true" />;
    case 'Pantry':
      return <Package className={className} aria-hidden="true" />;
  }
}
