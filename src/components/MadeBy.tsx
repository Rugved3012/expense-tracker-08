import { MADE_BY } from '../lib/config';

/** "Made with ♥ by Nikita & Rugved", the same credit as the opening screen. */
export function MadeBy({ className = '' }: { className?: string }) {
  return (
    <p className={`flex items-center gap-1.5 text-small text-ink-2 ${className}`}>
      Made with
      <svg viewBox="0 0 24 24" width="16" height="16" aria-label="love" role="img" className="fill-[#e0245e]">
        <path d="M12 21.2l-1.4-1.3C5.4 15.2 2 12.1 2 8.3 2 5.2 4.4 2.8 7.5 2.8c1.7 0 3.4.8 4.5 2.1 1.1-1.3 2.8-2.1 4.5-2.1 3.1 0 5.5 2.4 5.5 5.5 0 3.8-3.4 6.9-8.6 11.6L12 21.2z" />
      </svg>
      by <b className="font-semibold text-ink">{MADE_BY}</b>
    </p>
  );
}
