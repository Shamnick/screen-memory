import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
  faMagnifyingGlass,
  faLayerGroup,
  faGear,
  faArrowsRotate,
  faStar,
  faXmark,
} from '@fortawesome/free-solid-svg-icons';
import type { SearchResultItem, IndexStatus, IndexingProgress } from '@shared/ipc/contracts';
import { useDebounce } from './hooks/useDebounce';
import { ResultCard } from './features/search/ResultCard';
import { Viewer } from './features/viewer/Viewer';
import { SettingsPanel } from './features/settings/SettingsPanel';

const PAGE = 60;
type View = 'library' | 'settings';
type DateFilter = 'all' | 'today' | '7d' | '30d';

const DATE_FILTER_LABELS: Record<DateFilter, string> = {
  all: '全部时间',
  today: '今天',
  '7d': '最近 7 天',
  '30d': '最近 30 天',
};

function getDateRange(filter: DateFilter): { from?: string; to?: string } {
  if (filter === 'all') return {};

  const now = new Date();
  const from = new Date(now);
  if (filter === 'today') {
    from.setHours(0, 0, 0, 0);
  } else {
    from.setDate(from.getDate() - (filter === '7d' ? 6 : 29));
    from.setHours(0, 0, 0, 0);
  }
  return { from: from.toISOString(), to: now.toISOString() };
}

export function App(): JSX.Element {
  const [view, setView] = useState<View>('library');
  const [query, setQuery] = useState('');
  const [favoriteOnly, setFavoriteOnly] = useState(false);
  const [dateFilter, setDateFilter] = useState<DateFilter>('all');
  const [items, setItems] = useState<SearchResultItem[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [rescanning, setRescanning] = useState(false);
  const [viewerId, setViewerId] = useState<number | null>(null);
  const [status, setStatus] = useState<IndexStatus | null>(null);
  const [progress, setProgress] = useState<IndexingProgress | null>(null);

  const searchRef = useRef<HTMLInputElement>(null);
  const sentinelRef = useRef<HTMLDivElement>(null);
  const reqIdRef = useRef(0);
  const lastRefreshRef = useRef(0);

  const debouncedQuery = useDebounce(query, 160);
  const dateRange = useMemo(() => getDateRange(dateFilter), [dateFilter]);
  const hasMore = items.length < total;

  const runSearch = useCallback(async (q: string, onlyFavorites: boolean, range: { from?: string; to?: string }) => {
    const my = ++reqIdRef.current;
    setLoading(true);
    setSearchError(null);
    try {
      const res = await window.snap.search({
        q,
        limit: PAGE,
        offset: 0,
        favoriteOnly: onlyFavorites,
        from: range.from,
        to: range.to,
      });
      if (my === reqIdRef.current) {
        setItems(res.items);
        setTotal(res.total);
      }
    } catch (error) {
      console.error('Search failed', error);
      if (my === reqIdRef.current) setSearchError('搜索失败，请重试');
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
        from: dateRange.from,
        to: dateRange.to,
      });
      if (my === reqIdRef.current) {
        setItems((prev) => [...prev, ...res.items]);
        setTotal(res.total);
      }
    } catch (error) {
      console.error('Loading more screenshots failed', error);
      if (my === reqIdRef.current) setSearchError('加载更多截图失败，请重试');
    } finally {
      setLoadingMore(false);
    }
  }, [loading, loadingMore, items.length, total, debouncedQuery, favoriteOnly, dateRange]);

  useEffect(() => {
    runSearch(debouncedQuery, favoriteOnly, dateRange);
  }, [debouncedQuery, favoriteOnly, dateRange, runSearch]);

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
        runSearch(debouncedQuery, favoriteOnly, dateRange);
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
  }, [items.length, debouncedQuery, favoriteOnly, dateRange, runSearch]);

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
      setActionError(null);
      try {
        const updated = await window.snap.setFavorite(item.id, !item.isFavorite);
        if (!updated) return;
        if (favoriteOnly && !updated.isFavorite) {
          setItems((prev) => prev.filter((current) => current.id !== updated.id));
          setTotal((count) => Math.max(0, count - 1));
        } else {
          setItems((prev) => prev.map((current) => (current.id === updated.id ? { ...current, ...updated } : current)));
        }
      } catch (error) {
        console.error('Updating favorite failed', error);
        setActionError('收藏更新失败，请重试');
      }
    },
    [favoriteOnly],
  );

  const handleRescan = useCallback(async () => {
    setActionError(null);
    setRescanning(true);
    try {
      await window.snap.rescan();
    } catch (error) {
      console.error('Rescan failed', error);
      setActionError('重新扫描失败，请重试');
    } finally {
      setRescanning(false);
    }
  }, []);

  const busy = (status?.queued ?? 0) + (status?.processing ?? 0);
  const indexing = (progress?.scanning ?? false) || busy > 0;
  const indexLabel = progress?.scanning
    ? `正在扫描 ${progress.processed}/${progress.total}`
    : busy > 0
      ? `正在识别 ${busy} 张`
      : `${status?.done ?? 0} 张已整理`;

  return (
    <div className="app">
      <aside className="sidebar">
        <div className="sidebar-brand">
          <div className="brand-mark" aria-hidden="true">
            <FontAwesomeIcon icon={faLayerGroup} />
          </div>
          <div className="brand-copy">
            <strong>Screen Memory</strong>
            <span>截图记忆库</span>
          </div>
        </div>

        <nav className="nav" aria-label="主导航">
          <p className="nav-label">资料库</p>
          <button className={`nav-item ${view === 'library' ? 'active' : ''}`} onClick={() => setView('library')}>
            <FontAwesomeIcon icon={faLayerGroup} />
            <span>所有截图</span>
            <span className="nav-count">{status?.total ?? 0}</span>
          </button>
          <button className={`nav-item ${view === 'library' && favoriteOnly ? 'active' : ''}`} onClick={() => { setView('library'); setFavoriteOnly(true); }}>
            <FontAwesomeIcon icon={faStar} />
            <span>我的收藏</span>
          </button>
          <p className="nav-label nav-label-spaced">管理</p>
          <button className={`nav-item ${view === 'settings' ? 'active' : ''}`} onClick={() => setView('settings')}>
            <FontAwesomeIcon icon={faGear} />
            <span>设置</span>
          </button>
        </nav>

        <div className="sidebar-bottom">
          <div className="sidebar-index">
            <span className={`pulse ${indexing ? 'on' : ''}`} />
            <div>
              <strong>{indexLabel}</strong>
              <span>{status?.failed ? `${status.failed} 张需要重试` : '本机索引已就绪'}</span>
            </div>
          </div>
          <div className="sidebar-caption">内容只保存在这台 Mac 上</div>
        </div>
      </aside>

      <section className="workspace">
        <header className="topbar">
          <div className="window-title">
            <span>SCREEN MEMORY</span>
            <strong>{view === 'library' ? (favoriteOnly ? '我的收藏' : '截图库') : '设置'}</strong>
          </div>
          <div className="topbar-right">
            <button
              className="ghost-btn"
              title={rescanning ? '正在扫描' : '重新扫描'}
              aria-label={rescanning ? '正在扫描' : '重新扫描'}
              onClick={handleRescan}
              disabled={rescanning}
            >
              <FontAwesomeIcon icon={faArrowsRotate} spin={rescanning} />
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
                    {loading
                      ? '正在搜索…'
                      : `显示 ${items.length.toLocaleString()} / ${total.toLocaleString()} 张 · ${DATE_FILTER_LABELS[dateFilter]}`}
                  </p>
                </div>
                <div className="filter-controls">
                  <div className="view-switcher" role="group" aria-label="收藏筛选">
                    <button className={!favoriteOnly ? 'selected' : ''} onClick={() => setFavoriteOnly(false)}>
                      全部
                    </button>
                    <button className={favoriteOnly ? 'selected' : ''} onClick={() => setFavoriteOnly(true)}>
                      <FontAwesomeIcon icon={faStar} /> 收藏
                    </button>
                  </div>
                  <div className="view-switcher" role="group" aria-label="时间筛选">
                    {(Object.keys(DATE_FILTER_LABELS) as DateFilter[]).map((filter) => (
                      <button
                        key={filter}
                        className={dateFilter === filter ? 'selected' : ''}
                        onClick={() => setDateFilter(filter)}
                      >
                        {DATE_FILTER_LABELS[filter]}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
              <div className="searchbox">
                <FontAwesomeIcon icon={faMagnifyingGlass} className="searchbox-icon" />
                <input
                  ref={searchRef}
                  value={query}
                  autoFocus
                  placeholder="搜索 OCR 文字、文件名或备注，例如：租房押金、订单号、报错信息"
                  onChange={(event) => setQuery(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === 'Escape' && query) {
                      event.preventDefault();
                      setQuery('');
                    }
                  }}
                />
                {query ? (
                  <button className="search-clear" type="button" onClick={() => setQuery('')} aria-label="清空搜索" title="清空搜索">
                    <FontAwesomeIcon icon={faXmark} />
                  </button>
                ) : null}
                <kbd>⌘ / Ctrl F</kbd>
              </div>
              {searchError ? (
                <div className="inline-error" role="alert">
                  <span>{searchError}</span>
                  <button onClick={() => runSearch(debouncedQuery, favoriteOnly, dateRange)}>重试</button>
                </div>
              ) : null}
              {actionError ? <div className="inline-error" role="status">{actionError}</div> : null}
            </header>

            <main className="results">
              {items.length === 0 && !loading && searchError ? (
                <ErrorState onRetry={() => runSearch(debouncedQuery, favoriteOnly, dateRange)} />
              ) : items.length === 0 && !loading ? (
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
      </section>

      {viewerId !== null && (
        <Viewer
          id={viewerId}
          onClose={() => setViewerId(null)}
          onRemoved={() => runSearch(debouncedQuery, favoriteOnly, dateRange)}
        />
      )}
    </div>
  );
}

function ErrorState({ onRetry }: { onRetry: () => void }): JSX.Element {
  return (
    <div className="empty error-state">
      <span className="empty-mark">!</span>
      <h2>暂时无法加载截图</h2>
      <p>本地索引可能正在忙，请稍后再试。</p>
      <button onClick={onRetry}>重新搜索</button>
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
