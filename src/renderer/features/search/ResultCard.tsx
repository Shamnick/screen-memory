import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faImage, faStar, faTriangleExclamation } from '@fortawesome/free-solid-svg-icons';
import type { SearchResultItem } from '@shared/ipc/contracts';
import { formatDate, splitSnippet } from '../../lib/format';

interface Props {
  item: SearchResultItem;
  onOpen: (item: SearchResultItem) => void;
  onFavorite: (item: SearchResultItem) => void;
}

export function ResultCard({ item, onOpen, onFavorite }: Props): JSX.Element {
  const parts = splitSnippet(item.snippet || item.ocrText.slice(0, 160));

  return (
    <article
      className="card"
      role="button"
      tabIndex={0}
      onClick={() => onOpen(item)}
      onKeyDown={(event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          onOpen(item);
        }
      }}
      title={item.path}
    >
      <div className="card-media">
        {item.thumbUrl ? (
          <img src={item.thumbUrl} alt={item.filename} loading="lazy" />
        ) : (
          <span className="card-ph">
            <FontAwesomeIcon icon={item.status === 'failed' ? faTriangleExclamation : faImage} />
          </span>
        )}
        <button
          className={`card-favorite ${item.isFavorite ? 'active' : ''}`}
          onClick={(event) => {
            event.stopPropagation();
            onFavorite(item);
          }}
          aria-label={item.isFavorite ? '取消收藏' : '收藏截图'}
          title={item.isFavorite ? '取消收藏' : '收藏截图'}
        >
          <FontAwesomeIcon icon={faStar} />
        </button>
      </div>
      <div className="card-body">
        <div className="card-name">{item.filename}</div>
        <div className="card-date">{formatDate(item.modifiedAt)}</div>
        <p className="card-snippet">
          {parts.map((part, index) =>
            part.hit ? <mark key={index}>{part.text}</mark> : <span key={index}>{part.text}</span>,
          )}
        </p>
        {item.note ? <div className="card-note">备注 · {item.note}</div> : null}
      </div>
    </article>
  );
}
