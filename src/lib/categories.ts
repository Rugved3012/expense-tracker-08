// Category colours come from Indian rupee notes. The order is fixed and was
// checked for colour-blind separation; never reorder or recolour casually.
export type CategoryId =
  | 'food' | 'travel' | 'shopping' | 'fun' | 'bills' | 'study' | 'health' | 'subs' | 'other';

export interface Category {
  id: CategoryId;
  name: string;
  short: string;
  emoji: string;
  color: string;
  note: string; // which note inspired the colour
  lifestyle?: boolean;
}

export const CATEGORIES: Category[] = [
  { id: 'food', name: 'Food & drinks', short: 'Food', emoji: '🍛', color: '#7A5CD0', note: '₹100 lavender' },
  { id: 'travel', name: 'Travel', short: 'Travel', emoji: '🛺', color: '#6B9A1F', note: '₹20 green' },
  { id: 'shopping', name: 'Shopping', short: 'Shopping', emoji: '🛍️', color: '#CF3F86', note: '₹2000 magenta', lifestyle: true },
  { id: 'fun', name: 'Fun & outings', short: 'Fun', emoji: '🎬', color: '#E0A019', note: '₹200 yellow', lifestyle: true },
  { id: 'bills', name: 'Bills & recharge', short: 'Bills', emoji: '📶', color: '#13A08C', note: '₹5 teal' },
  { id: 'study', name: 'Study', short: 'Study', emoji: '📚', color: '#A8582A', note: '₹10 chocolate' },
  { id: 'health', name: 'Health', short: 'Health', emoji: '💊', color: '#1E92CC', note: '₹50 blue' },
  { id: 'subs', name: 'Subscriptions', short: 'Subs', emoji: '🔁', color: '#E26240', note: '₹1000 red-orange', lifestyle: true },
  { id: 'other', name: 'Other', short: 'Other', emoji: '🧾', color: '#8A8797', note: '₹500 stone grey' },
];

export const CAT: Record<CategoryId, Category> = Object.fromEntries(
  CATEGORIES.map((c) => [c.id, c]),
) as Record<CategoryId, Category>;

export const isCategory = (v: string): v is CategoryId => v in CAT;
