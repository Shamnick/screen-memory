import { useCallback, useEffect, useRef, useState } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
  faMagnifyingGlass,
  faLayerGroup,
  faGear,
  faArrowsRotate,
  faStar,
} from '@fortawesome/free-solid-svg-icons';
import type { SearchResultItem, IndexStatus, IndexingProgress } from '@shared/ipc/contracts';
import { useDebounce } from './hooks/useDebounce';
import { ResultCard } from './features/search/ResultCard';
import { Viewer } from './features/viewer/Viewer';
import { SettingsPanel } from './features/settings/SettingsPanel';

const PAGE = 60;
type View = 'library' | 'settings';

export function App(): JSX.Element {
  const [view, setView] = useState<View>('library');
  const [query, setQuery] = useState('');
  const [favoriteOnly, setFavoriteOnly] = useState(false);
  const [items, setItems] = useState<SearchResultItem[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [viewerId, setViewerId] = useState<number | null>(null);
  const [status, setStatus] = useState<IndexStatus | null>(null);
  const [progress, setProgress] = useState<IndexingProgress | null>(null);

  const searchRef = useRef<HTMLInputElement>(null);
  const sentinelRef = useRef<HTMLDivElement>(null);
  const reqIdRef = useRef(0);
  const lastRefreshRef = useRef(0);

  const debouncedQuery = useDebounce(query, 160);
  const hasMore = items.length < total;

  const runSearch = useCallback(async (q: string, onlyFavorites: boolean) => {
    const my = ++reqIdRef.current;
    setLoading(true);
    try {
      const res = await window.snap.search({ q, limit: PAGE, offset: 0, favoriteOnly: onlyFavorites });
      if (my === reqIdRef.current) {
        setItems(res.items);
        setTotal(res.total);
      }
    } finally {
      if (my === reqIdRef.current) setLoading(false);
    }
  }, []);

  const loadMore = useCallback(async () => {
    if (loading || loadingMore || items.length >= total) return;
    const my = reqIdRef.current;
    setLoadingMore(true);
    try {
      const res = await window.snap.search({
        q: debouncedQuery,
        limit: PAGE,
        offset: items.length,
        favoriteOnly,
      });
      if (my === reqIdRef.current) {
        setItems((prev) => [...prev, ...res.items]);
        setTotal(res.total);
      }
    } finally {
      setLoadingMore(false);
    }
  }, [loading, loadingMore, items.length, total, debouncedQuery, favoriteOnly]);

  useEffect(() => {
    runSearch(debouncedQuery, favoriteOnly);
  }, [debouncedQuery, favoriteOnly, runSearch]);

  useEffect(() => {
    const el = sentinelRef.current;
    if (!el || !hasMore) return;
    const ob = new IntersectionObserver((entries) => entries[0].isIntersecting && loadMore(), {
      rootMargin: '500px',
    });
    ob.observe(el);
    return () => ob.disconnect();
  }, [hasMore, loadMore]);

  useEffect(() => {
    const refreshStatus = () => window.snap.getIndexStatus().then(setStatus);
    refreshStatus();

    const offProgress = window.snap.onIndexingProgress((p) => {
      setProgress(p.scanning ? p : null);
      refreshStatus();
    });
    const offAdded = window.snap.onItemAdded(() => {
      refreshStatus();
      const now = Date.now();
      if (items.length <= PAGE && now - lastRefreshRef.current > 1500) {
        lastRefreshRef.current = now;
        runSearch(debouncedQuery, favoriteOnly);
      }
    });
    const offRemoved = window.snap.onItemRemoved((id) => {
      refreshStatus();
      setItems((prev) => prev.filter((item) => item.id !== id));
      setTotal((count) => Math.max(0, count - 1));
    });
    return () => {
      offProgress();
      offAdded();
      offRemoved();
    };
  }, [items.length, debouncedQuery, favoriteOnly, runSearch]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'f') {
        event.preventDefault();
        setView('library');
        setTimeout(() => searchRef.current?.focus(), 0);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const handleFavorite = useCallback(
    async (item: SearchResultItem) => {
      const updated = await window.snap.setFavorite(item.id, !item.isFavorite);
      if (!updated) return;
      if (favoriteOnly && !updated.isFavorite) {
        setItems((prev) => prev.filter((current) => current.id !== updated.id));
        setTotal((count) => Math.max(0, count - 1));
      } else {
        setItems((prev) => prev.map((current) => (current.id === updated.id ? { ...current, ...updated } : current)));
      }
    },
    [favoriteOnly],
  );

  const busy = (status?.queued ?? 0) + (status?.processing ?? 0);
  const indexing = (progress?.scanning ?? false) || busy > 0;
  const indexLabel = progress?.scanning
    ? `正在扫描 ${progress.processed}/${progress.total}`
    : busy > 0
      ? `正在识别 ${busy} 张`
      : `${status?.done ?? 0} 张已整理`;

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">
          <strong>Screen Memory</strong>
          <span>截图记忆库</span>
        </div>

        <nav className="nav" aria-label="主导航">
          <button className={`nav-item ${view === 'library' ? 'active' : ''}`} onClick={() => setView('library')}>
            <FontAwesomeIcon icon={faLayerGroup} />
            <span>截图库</span>
          </button>
          <button className={`nav-item ${view === 'settings' ? 'active' : ''}`} onClick={() => setView('settings')}>
            <FontAwesomeIcon icon={faGear} />
            <span>设置</span>
          </button>
        </nav>

        <div className="topbar-right">
          <div className="status-cluster">
            <span className={`pulse ${indexing ? 'on' : ''}`} />
            <span>{indexLabel}</span>
            {status && status.failed > 0 ? <span className="failed">· {status.failed} 张失败</span> : null}
          </div>
          <button className="ghost-btn" title="重新扫描" onClick={() => window.snap.rescan()}>
            <FontAwesomeIcon icon={faArrowsRotate} />
          </button>
        </div>
      </header>

      {progress?.scanning && progress.total > 0 && (
        <div className="topbar-progress">
          <span style={{ width: `${(progress.processed / progress.total) * 100}%` }} />
        </div>
      )}

      <div className="content">
        {view === 'library' ? (
          <>
            <header className="hero">
              <div className="hero-row">
                <div>
                  <h1>{favoriteOnly ? '我的收藏' : '截图库'}</h1>
                  <p className="hero-sub">
                    {loading ? '正在搜索…' : `显示 ${items.length.toLocaleString()} / ${total.toLocaleString()} 张`}
                  </p>
                </div>
                <div className="view-switcher" role="group" aria-label="筛选截图">
                  <button className={!favoriteOnly ? 'selected' : ''} onClick={() => setFavoriteOnly(false)}>
                    全部
                  </button>
                  <button className={favoriteOnly ? 'selected' : ''} onClick={() => setFavoriteOnly(true)}>
                    <FontAwesomeIcon icon={faStar} /> 收藏
                  </button>
                </div>
              </div>
              <div className="searchbox">
                <FontAwesomeIcon icon={faMagnifyingGlass} className="searchbox-icon" />
                <input
                  ref={searchRef}
                  value={query}
                  autoFocus
                  placeholder="搜索截图里的文字，例如：租房押金、订单号、报错信息"
                  onChange={(event) => setQuery(event.target.value)}
                />
                <kbd>⌘ / Ctrl F</kbd>
              </div>
            </header>

            <main className="results">
              {items.length === 0 && !loading ? (
                <Empty query={query} empty={!!status && status.total === 0} favoriteOnly={favoriteOnly} onSettings={() => setView('settings')} />
              ) : (
                <>
                  <div className="grid">
                    {items.map((item) => (
                      <ResultCard key={item.id} item={item} onOpen={(current) => setViewerId(current.id)} onFavorite={handleFavorite} />
                    ))}
                  </div>
                  {hasMore && (
                    <div className="load-more" ref={sentinelRef}>
                      <button onClick={loadMore} disabled={loadingMore}>
                        {loadingMore ? '正在加载…' : `继续加载 · 还剩 ${(total - items.length).toLocaleString()} 张`}
                      </button>
                    </div>
                  )}
                </>
              )}
            </main>
          </>
        ) : (
          <SettingsPanel onClose={() => setView('library')} />
        )}
      </div>

      {viewerId !== null && (
        <Viewer id={viewerId} onClose={() => setViewerId(null)} onRemoved={() => runSearch(debouncedQuery, favoriteOnly)} />
      )}
    </div>
  );
}

function Empty({
  query,
  empty,
  favoriteOnly,
  onSettings,
}: {
  query: string;
  empty: boolean;
  favoriteOnly: boolean;
  onSettings: () => void;
}): JSX.Element {
  return (
    <div className="empty">
      <span className="empty-mark">
        <FontAwesomeIcon icon={favoriteOnly ? faStar : faMagnifyingGlass} size="lg" />
      </span>
      {query ? (
        <>
          <h2>没有找到“{query}”</h2>
          <p>换个说法，或者少输入几个词再试试。</p>
        </>
      ) : favoriteOnly ? (
        <>
          <h2>还没有收藏</h2>
          <p>在截图详情里点星星，重要内容会出现在这里。</p>
        </>
      ) : empty ? (
        <>
          <h2>还没有截图</h2>
          <p>添加一个截图文件夹，Screen Memory 就会开始整理。</p>
          <button onClick={onSettings}>去添加文件夹</button>
        </>
      ) : (
        <>
          <h2>搜索你的截图</h2>
          <p>输入截图里出现过的文字，马上找回原图。</p>
        </>
      )}
    </div>
  );
}
