// Learns which category a merchant belongs to.
// 1. Exact memory: once you set "Chai Point" to Food, it stays Food.
// 2. Naive Bayes over words, trained on your own corrected transactions plus a
//    starter list of Indian merchants. It improves every time you fix one.
import { CATEGORIES, type CategoryId } from './categories';
import type { LearnRule, Txn } from './types';

const STOP = new Set([
  'upi', 'pvt', 'ltd', 'limited', 'private', 'india', 'payment', 'payments', 'paid', 'to', 'from', 'the', 'and', 'of',
  'for', 'via', 'ref', 'no', 'txn', 'id', 'p2m', 'p2a', 'dr', 'cr', 'by', 'at', 'on', 'in', 'a', 'mr', 'ms', 'pay',
  'bank', 'ybl', 'okaxis', 'oksbi', 'okhdfcbank', 'okicici', 'paytm', 'ibl', 'axl', 'icici', 'hdfc', 'sbi', 'axis',
  'store', 'services', 'service', 'technologies', 'tech', 'online', 'com', 'www', 'co', 'merchant', 'debited', 'credited',
]);

/** "SWIGGY@ICICI", "Swiggy Limited" and "swiggy" all become "swiggy". */
export function merchantKey(raw: string): string {
  const s = raw
    .toLowerCase()
    .replace(/@[a-z0-9.]+/g, ' ')
    .replace(/[^a-z\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 1 && !STOP.has(w));
  return s.slice(0, 3).join(' ');
}

export function tokens(raw: string): string[] {
  return raw
    .toLowerCase()
    .replace(/@[a-z0-9.]+/g, ' ')
    .replace(/[^a-z\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 2 && !STOP.has(w));
}

/** Starter knowledge: common merchants and words in India. */
export const SEED: Record<CategoryId, string[]> = {
  food: ['swiggy', 'zomato', 'dominos', 'pizza', 'kfc', 'mcdonalds', 'burger', 'cafe', 'chai', 'tea', 'coffee', 'starbucks',
    'canteen', 'mess', 'restaurant', 'dhaba', 'bakery', 'blinkit', 'zepto', 'instamart', 'bigbasket', 'dmart', 'grocery',
    'kirana', 'fruits', 'milk', 'dairy', 'haldiram', 'biryani', 'eatsure', 'faasos', 'subway', 'juice', 'snacks', 'food',
    'sweets', 'chaayos', 'tapri', 'momos', 'icecream', 'amul', 'vegetables', 'hotel'],
  travel: ['uber', 'ola', 'rapido', 'irctc', 'redbus', 'metro', 'petrol', 'fuel', 'indianoil', 'hpcl', 'bpcl', 'shell',
    'makemytrip', 'goibibo', 'indigo', 'airindia', 'akasa', 'cab', 'bus', 'train', 'fastag', 'parking', 'yulu', 'bounce',
    'ixigo', 'railway', 'toll', 'auto', 'taxi', 'flight', 'travels', 'blablacar', 'nammayatri'],
  shopping: ['amazon', 'flipkart', 'myntra', 'ajio', 'meesho', 'nykaa', 'decathlon', 'lenskart', 'croma', 'reliance',
    'trends', 'zara', 'westside', 'pantaloons', 'mall', 'shoppers', 'stop', 'tatacliq', 'snapdeal', 'boat', 'clothing',
    'fashion', 'footwear', 'bata', 'puma', 'nike', 'adidas', 'mobile', 'electronics', 'gift'],
  fun: ['bookmyshow', 'pvr', 'inox', 'cinepolis', 'cinema', 'movie', 'movies', 'game', 'games', 'gaming', 'steam',
    'playstation', 'concert', 'club', 'bowling', 'event', 'events', 'district', 'paytminsider', 'insider', 'party',
    'trip', 'resort', 'waterpark', 'turf', 'cricket', 'sports', 'smaaash', 'timezone'],
  bills: ['jio', 'airtel', 'vodafone', 'bsnl', 'recharge', 'electricity', 'bescom', 'msedcl', 'tatapower', 'adani',
    'water', 'gas', 'broadband', 'act', 'wifi', 'fibernet', 'rent', 'pg', 'hostel', 'maintenance', 'bill', 'bills',
    'prepaid', 'postpaid', 'dth', 'tatasky', 'tataplay', 'lpg', 'indane'],
  study: ['college', 'university', 'fees', 'fee', 'exam', 'book', 'books', 'stationery', 'xerox', 'print', 'printout',
    'coursera', 'udemy', 'unacademy', 'byjus', 'physicswallah', 'library', 'notebook', 'pen', 'tuition', 'coaching',
    'course', 'academy', 'institute', 'school', 'leetcode', 'geeksforgeeks', 'scaler'],
  health: ['pharmacy', 'medical', 'medicals', 'apollo', 'medplus', 'pharmeasy', 'netmeds', 'tata', 'hospital',
    'clinic', 'doctor', 'lab', 'labs', 'diagnostics', 'gym', 'cult', 'cultfit', 'chemist', 'medicine', 'medicines',
    'dental', 'health', 'healthcare', 'practo', 'fitness', 'mg'],
  subs: ['netflix', 'spotify', 'prime', 'hotstar', 'jiocinema', 'jiohotstar', 'youtube', 'premium', 'apple', 'icloud',
    'google', 'chatgpt', 'openai', 'notion', 'canva', 'sonyliv', 'zee', 'subscription', 'membership', 'linkedin',
    'gaana', 'wynk', 'audible', 'kindle', 'github', 'figma', 'autopay', 'mandate'],
  other: ['atm', 'cash', 'transfer', 'wallet', 'charity', 'donation', 'temple', 'misc'],
};

export interface Model {
  memory: Map<string, CategoryId>;
  wordCounts: Map<CategoryId, Map<string, number>>;
  catTotals: Map<CategoryId, number>;
  docCounts: Map<CategoryId, number>;
  vocab: Set<string>;
  learnedCount: number;
}

const SEED_WEIGHT = 2;

export function train(txns: Txn[], rules: LearnRule[]): Model {
  const wordCounts = new Map<CategoryId, Map<string, number>>();
  const catTotals = new Map<CategoryId, number>();
  const docCounts = new Map<CategoryId, number>();
  const vocab = new Set<string>();
  for (const c of CATEGORIES) {
    wordCounts.set(c.id, new Map());
    catTotals.set(c.id, 0);
    docCounts.set(c.id, 1);
  }
  const add = (cat: CategoryId, words: string[], w: number) => {
    const wc = wordCounts.get(cat)!;
    for (const t of words) {
      wc.set(t, (wc.get(t) ?? 0) + w);
      catTotals.set(cat, catTotals.get(cat)! + w);
      vocab.add(t);
    }
    docCounts.set(cat, docCounts.get(cat)! + 1);
  };
  for (const c of CATEGORIES) for (const w of SEED[c.id]) add(c.id, [w], SEED_WEIGHT);
  for (const t of txns) if (t.kind === 'spend') add(t.category, tokens(`${t.merchant} ${t.note ?? ''}`), 1);
  const memory = new Map<string, CategoryId>();
  for (const r of rules) memory.set(r.key, r.category);
  return { memory, wordCounts, catTotals, docCounts, vocab, learnedCount: rules.length };
}

export interface Guess {
  category: CategoryId;
  confidence: number;
  why: 'learned' | 'words' | 'none';
}

export function classify(model: Model, merchant: string, note = ''): Guess {
  const key = merchantKey(merchant);
  const remembered = key ? model.memory.get(key) : undefined;
  if (remembered) return { category: remembered, confidence: 1, why: 'learned' };

  const words = tokens(`${merchant} ${note}`);
  if (!words.some((w) => model.vocab.has(w))) return { category: 'other', confidence: 0, why: 'none' };

  const V = model.vocab.size;
  const totalDocs = [...model.docCounts.values()].reduce((a, b) => a + b, 0);
  const scores = CATEGORIES.map((c) => {
    const wc = model.wordCounts.get(c.id)!;
    const tot = model.catTotals.get(c.id)!;
    let lp = Math.log(model.docCounts.get(c.id)! / totalDocs);
    for (const w of words) if (model.vocab.has(w)) lp += Math.log(((wc.get(w) ?? 0) + 0.1) / (tot + 0.1 * V));
    return { id: c.id, lp };
  });
  const max = Math.max(...scores.map((s) => s.lp));
  const exp = scores.map((s) => ({ id: s.id, p: Math.exp(s.lp - max) }));
  const z = exp.reduce((a, b) => a + b.p, 0);
  const best = exp.reduce((a, b) => (b.p > a.p ? b : a));
  const confidence = best.p / z;
  if (confidence < 0.4) return { category: 'other', confidence, why: 'none' };
  return { category: best.id, confidence, why: 'words' };
}
