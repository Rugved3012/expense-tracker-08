import { CAT } from '../lib/categories';
import { rupeesExact } from '../lib/money';
import type { Txn } from '../lib/types';
import { CatBadge } from './ui';

const TAG: Partial<Record<string, string>> = {
  sms: 'From SMS',
  screenshot: 'From screenshot',
  receipt: 'From receipt',
  autopay: 'Autopay',
  split: 'Split',
  emergency: 'Emergency fund',
  goal: 'Goal jar',
};

export function TxnRow({ t, onClick }: { t: Txn; onClick?: () => void }) {
  const credit = t.kind === 'settle' || t.kind === 'income';
  const tags = [TAG[t.origin], t.oneTime ? 'One-time' : undefined, t.kind === 'lend' ? 'Lent' : undefined].filter(Boolean);
  return (
    <button onClick={onClick} className="flex w-full items-center gap-3 py-2.5 text-left">
      <CatBadge id={t.category} />
      <span className="min-w-0 flex-1">
        <span className="block truncate font-semibold">{t.merchant}</span>
        <span className="block truncate text-small text-ink-2">
          {t.kind === 'income' ? 'Money received' : t.kind === 'settle' ? 'Paid back to you' : CAT[t.category].name}
          {tags.length > 0 && <span className="text-ink-3"> ({tags.join(', ')})</span>}
        </span>
      </span>
      <span className={`num shrink-0 font-semibold ${credit ? 'text-good' : ''}`}>
        {credit ? '+' : '−'}
        {rupeesExact(t.amount)}
      </span>
    </button>
  );
}
