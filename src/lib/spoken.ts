// Turns a spoken quick-add like "chai 20", "paid 250 at Swiggy" or "चाय 20" into an amount and a name.

const DEVANAGARI_DIGITS = '०१२३४५६७८९';
const HINDI_WORDS: Record<string, string> = {
  चाय: 'chai', ऑटो: 'auto', ओटो: 'auto', रिक्शा: 'rickshaw', बस: 'bus', मेट्रो: 'metro', खाना: 'khana', नाश्ता: 'nashta',
  समोसा: 'samosa', किराया: 'kiraya', दवाई: 'dawai', दवा: 'dawa', पेट्रोल: 'petrol', मूवी: 'movie', फिल्म: 'film',
  किताब: 'kitab', कॉफी: 'coffee', दूध: 'doodh', सब्ज़ी: 'sabzi', सब्जी: 'sabzi', रिचार्ज: 'recharge', बिल: 'bill', जूते: 'shoes',
};
const FILLER = new Set([
  'i', 'spent', 'spend', 'paid', 'pay', 'gave', 'for', 'on', 'at', 'to', 'in', 'of', 'the', 'a', 'an', 'today', 'just', 'rupees', 'rupee',
  'rs', 'inr', 'bucks', 'rupaye', 'rupay', 'ka', 'ki', 'ke', 'ko', 'mein', 'me', 'pe', 'par', 'diye', 'diya', 'kharcha', 'kharch', 'liya',
  'li', 'le', 'aaj', 'maine', 'mene', 'and', 'add', 'रुपये', 'रुपए', 'रुपया', 'का', 'की', 'के', 'को', 'में', 'पे', 'पर', 'दिए', 'दिये',
  'खर्चा', 'खर्च', 'लिया', 'ली', 'आज', 'मैंने',
]);
const ONES: Record<string, number> = {
  zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12,
  thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19,
};
const TENS: Record<string, number> = { twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 };

/** "two hundred fifty" → 250, "fifteen hundred" → 1500. Returns the number and which words it used. */
function wordNumber(words: string[]): { value: number; used: Set<number> } | null {
  let total = 0;
  let cur = 0;
  const used = new Set<number>();
  let started = false;
  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    if (w in ONES) cur += ONES[w];
    else if (w in TENS) cur += TENS[w];
    else if (w === 'hundred' && started) cur *= 100;
    else if (w === 'thousand' && started) {
      total += cur * 1000;
      cur = 0;
    } else if (w === 'and' && started) {
      /* "two hundred and fifty" */
    } else if (started) break;
    else continue;
    started = true;
    used.add(i);
  }
  const value = total + cur;
  return started && value > 0 ? { value, used } : null;
}

const title = (w: string) => (/^[a-z]/.test(w) ? w[0].toUpperCase() + w.slice(1) : w);

export function parseSpoken(input: string): { amount: number; merchant: string } | null {
  let text = input.replace(/[०-९]/g, (d) => String(DEVANAGARI_DIGITS.indexOf(d))).toLowerCase();
  let amount: number | null = null;
  const m = text.match(/(?:₹|rs\.?\s*|inr\s*)?(\d[\d,]*(?:\.\d{1,2})?)\s*(k\b|हज़ार|हजार|thousand)?/);
  if (m) {
    amount = Number(m[1].replace(/,/g, '')) * (m[2] ? 1000 : 1);
    text = text.replace(m[0], ' ');
  }
  let words = text.split(/[\s,.!?₹]+/).filter(Boolean);
  if (amount === null) {
    const w = wordNumber(words);
    if (w) {
      amount = w.value;
      words = words.filter((_, i) => !w.used.has(i));
    }
  }
  if (!amount || !(amount > 0) || amount > 10_000_000) return null;
  const merchant = words
    .map((w) => HINDI_WORDS[w] ?? w)
    .filter((w) => !FILLER.has(w))
    .slice(0, 5)
    .map(title)
    .join(' ');
  return { amount: Math.round(amount * 100) / 100, merchant };
}
