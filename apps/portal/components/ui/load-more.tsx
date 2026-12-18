import { Button } from './button';

type Props = { nextCursor: string | undefined; label: string; onLoadMore: (cursor: string) => void; busy?: boolean };

// Suite d'une liste `{ items, nextCursor? }` : rien à la dernière page.
export function LoadMore({ nextCursor, label, onLoadMore, busy = false }: Props) {
  if (nextCursor === undefined) return null;
  return (
    <div className="ui-load-more">
      <Button variant="secondary" busy={busy} onClick={() => onLoadMore(nextCursor)}>{label}</Button>
    </div>
  );
}
