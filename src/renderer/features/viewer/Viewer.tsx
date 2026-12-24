import { useEffect, useMemo, useState } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
  faUpRightFromSquare,
  faFolderOpen,
  faCopy,
  faArrowsRotate,
  faTrashCan,
  faXmark,
  faStar,
  faLink,
  faEnvelope,
  faPhone,
  faKey,
} from '@fortawesome/free-solid-svg-icons';
import type { ScreenshotDTO } from '@shared/ipc/contracts';
import { formatBytes, formatDate } from '../../lib/format';
import { extractEntities, type ExtractedEntity, type ExtractedEntityKind } from '../../lib/extract';

interface Props {
  id: number;
  onClose: () => void;
  onRemoved: (id: number) => void;
}

export function Viewer({ id, onClose, onRemoved }: Props): JSX.Element {
  const [item, setItem] = useState<ScreenshotDTO | null>(null);
  const [error, setError] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [savingNote, setSavingNote] = useState(false);
  const [copied, setCopied] = useState(false);
  const [copiedEntity, setCopiedEntity] = useState<string | null>(null);

  const entities = useMemo(() => (item ? extractEntities(item.ocrText) : []), [item]);

  useEffect(() => {
    let active = true;
    window.snap
      .getItem(id)
      .then((dto) => {
        if (!active) return;
        if (!dto) {
          setLoadError(true);
          return;
        }
        setItem(dto);
        setNote(dto.note);
      })
      .catch((reason) => {
        console.error('Loading screenshot failed', reason);
        if (active) setLoadError(true);
      });
    return () => {
      active = false;
    };
  }, [id]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  if (!item) {
    return (
      <div className="modal-backdrop" onClick={onClose}>
        <div className="viewer-loading">{loadError ? '无法加载这张截图。' : '正在加载…'}</div>
      </div>
    );
  }

  const toggleFavorite = async () => {
    setActionError(null);
    try {
      const updated = await window.snap.setFavorite(item.id, !item.isFavorite);
      if (updated) setItem(updated);
    } catch (reason) {
      console.error('Updating favorite failed', reason);
      setActionError('收藏更新失败，请重试');
    }
  };

  const saveNote = async () => {
    setSavingNote(true);
    setActionError(null);
    try {
      const updated = await window.snap.saveNote(item.id, note);
      if (updated) {
        setItem(updated);
        setNote(updated.note);
      }
    } catch (reason) {
      console.error('Saving note failed', reason);
      setActionError('备注保存失败，请重试');
    } finally {
      setSavingNote(false);
    }
  };

  const copyText = async () => {
    setActionError(null);
    try {
      await window.snap.copyText(item.id);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1400);
    } catch (reason) {
      console.error('Copying OCR text failed', reason);
      setActionError('复制识别文字失败，请重试');
    }
  };

  const copyEntity = async (value: string) => {
    setActionError(null);
    try {
      await window.snap.copyValue(value);
      setCopiedEntity(value);
      window.setTimeout(() => setCopiedEntity((current) => (current === value ? null : current)), 1400);
    } catch (reason) {
      console.error('Copying extracted value failed', reason);
      setActionError('复制提取内容失败，请重试');
    }
  };

  const runAction = async (action: () => Promise<void>, message: string) => {
    setActionError(null);
    try {
      await action();
    } catch (reason) {
      console.error(message, reason);
      setActionError(message);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="viewer" onClick={(event) => event.stopPropagation()}>
        <button className="viewer-close" onClick={onClose} aria-label="关闭">
          <FontAwesomeIcon icon={faXmark} />
        </button>

        <div className="viewer-stage">
          {error ? (
            <div className="viewer-missing">原始文件不存在，可能已经被移动或删除。</div>
          ) : (
            <img src={item.fileUrl} alt={item.filename} onError={() => setError(true)} />
          )}
        </div>

        <aside className="viewer-side">
          <div className="viewer-heading">
            <div>
              <h2 title={item.path}>{item.filename}</h2>
              <p className="viewer-path" title={item.path}>{item.path}</p>
            </div>
            <button
              className={`viewer-star ${item.isFavorite ? 'active' : ''}`}
              onClick={toggleFavorite}
              aria-label={item.isFavorite ? '取消收藏' : '收藏截图'}
              title={item.isFavorite ? '取消收藏' : '收藏截图'}
            >
              <FontAwesomeIcon icon={faStar} />
            </button>
          </div>

          <div className="chips">
            <span className="chip">{formatDate(item.modifiedAt)}</span>
            <span className="chip">{formatBytes(item.fileSize)}</span>
            {item.width && item.height ? <span className="chip">{item.width}×{item.height}</span> : null}
            <span className={`chip ${item.status === 'failed' ? 'chip-bad' : 'chip-ok'}`}>{item.status}</span>
            {item.ocrConfidence != null ? <span className="chip">OCR {item.ocrConfidence}%</span> : null}
          </div>

          {actionError ? <div className="viewer-error" role="alert">{actionError}</div> : null}

          <div className="viewer-actions">
            <button onClick={() => runAction(() => window.snap.open(item.id), '打开原图失败，请重试')}>
              <FontAwesomeIcon icon={faUpRightFromSquare} /> 打开原图
            </button>
            <button onClick={() => runAction(() => window.snap.reveal(item.id), '显示文件失败，请重试')}>
              <FontAwesomeIcon icon={faFolderOpen} /> 显示文件
            </button>
            <button onClick={() => runAction(() => window.snap.copyPath(item.id), '复制路径失败，请重试')}>
              <FontAwesomeIcon icon={faCopy} /> 复制路径
            </button>
            <button onClick={copyText}>
              <FontAwesomeIcon icon={faCopy} /> {copied ? '已复制文字' : '复制识别文字'}
            </button>
            <button onClick={() => runAction(() => window.snap.reindex(item.id), '重新识别失败，请重试')}>
              <FontAwesomeIcon icon={faArrowsRotate} /> 重新识别
            </button>
            <button
              className="danger"
              onClick={() =>
                runAction(async () => {
                  await window.snap.removeItem(item.id);
                  onRemoved(item.id);
                  onClose();
                }, '移除截图失败，请重试')
              }
            >
              <FontAwesomeIcon icon={faTrashCan} /> 从库中移除
            </button>
          </div>

          <div className="viewer-note">
            <div className="viewer-section-heading">
              <h3>我的备注</h3>
              <button onClick={saveNote} disabled={savingNote}>
                {savingNote ? '保存中…' : '保存'}
              </button>
            </div>
            <textarea
              value={note}
              maxLength={5000}
              placeholder="记下这张截图以后为什么有用…"
              onChange={(event) => setNote(event.target.value)}
            />
            <div className="note-count">{note.length}/5000</div>
          </div>

          <div className="viewer-entities">
            <div className="viewer-section-heading">
              <h3>提取到的内容</h3>
              {entities.length ? <span className="section-count">{entities.length} 项</span> : null}
            </div>
            {entities.length ? (
              <div className="entity-list">
                {entities.map((entity) => (
                  <EntityButton
                    key={`${entity.kind}-${entity.value}`}
                    entity={entity}
                    copied={copiedEntity === entity.value}
                    onCopy={copyEntity}
                  />
                ))}
              </div>
            ) : (
              <p className="muted entity-empty">没有识别到链接、邮箱、电话或验证码。</p>
            )}
          </div>

          <div className="viewer-ocr">
            <h3>识别文字</h3>
            {item.ocrText ? <pre>{item.ocrText}</pre> : <p className="muted">没有识别出文字。</p>}
          </div>
        </aside>
      </div>
    </div>
  );
}

function EntityButton({
  entity,
  copied,
  onCopy,
}: {
  entity: ExtractedEntity;
  copied: boolean;
  onCopy: (value: string) => void;
}): JSX.Element {
  return (
    <button className="entity-item" type="button" onClick={() => onCopy(entity.value)} title="点击复制">
      <span className={`entity-icon entity-${entity.kind}`}>
        <FontAwesomeIcon icon={entityIcon(entity.kind)} />
      </span>
      <span className="entity-value">
        <strong>{entityLabel(entity.kind)}</strong>
        <span>{entity.value}</span>
      </span>
      <span className="entity-copy-state">{copied ? '已复制' : '复制'}</span>
    </button>
  );
}

function entityLabel(kind: ExtractedEntityKind): string {
  return { url: '链接', email: '邮箱', phone: '电话', code: '验证码' }[kind];
}

function entityIcon(kind: ExtractedEntityKind) {
  return { url: faLink, email: faEnvelope, phone: faPhone, code: faKey }[kind];
}
