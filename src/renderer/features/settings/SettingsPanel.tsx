import { useEffect, useState } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faPlus, faTrashCan, faFolder } from '@fortawesome/free-solid-svg-icons';
import type { Settings } from '@shared/ipc/contracts';

interface Props {
  onClose: () => void;
}

export function SettingsPanel({ onClose }: Props): JSX.Element {
  const [settings, setSettings] = useState<Settings | null>(null);
  const [workerDraft, setWorkerDraft] = useState<string | null>(null);

  useEffect(() => {
    window.snap.getSettings().then(setSettings);
  }, []);

  if (!settings) {
    return (
      <div className="settings">
        <p className="muted">正在加载设置…</p>
      </div>
    );
  }

  const addFolder = async () => {
    const path = await window.snap.pickFolder();
    if (path) setSettings(await window.snap.addFolder(path));
  };

  const removeFolder = async (path: string) => {
    if (confirm(`停止监控并从索引中移除这个文件夹吗？\n${path}`)) {
      setSettings(await window.snap.removeFolder(path));
    }
  };

  const update = async (patch: Partial<Settings>) =>
    setSettings(await window.snap.updateSettings(patch));

  return (
    <div className="settings">
      <header className="hero">
        <div className="hero-row">
          <div>
            <h1>设置</h1>
            <p className="hero-sub">管理截图文件夹、OCR 和本地数据</p>
          </div>
          <button onClick={onClose}>完成</button>
        </div>
      </header>

      <div className="settings-body">
        <section className="card-panel">
          <div className="panel-title">
            <div>
              <h3>监控文件夹</h3>
              <p className="hint">新截图会自动进入索引，原始文件不会被移动。</p>
            </div>
            <button className="soft" onClick={addFolder}>
              <FontAwesomeIcon icon={faPlus} /> 添加文件夹
            </button>
          </div>
          <ul className="folder-list">
            {settings.folders.map((folder) => (
              <li key={folder.id}>
                <FontAwesomeIcon icon={faFolder} className="folder-ico" />
                <span title={folder.path}>{folder.path}</span>
                <button
                  className="icon-danger"
                  title="移除"
                  onClick={() => removeFolder(folder.path)}
                >
                  <FontAwesomeIcon icon={faTrashCan} />
                </button>
              </li>
            ))}
            {settings.folders.length === 0 && <li className="muted">还没有添加文件夹。</li>}
          </ul>
        </section>

        <div className="settings-grid">
          <section className="card-panel">
            <h3>OCR 语言</h3>
            <input
              value={settings.ocrLanguage}
              onChange={(event) => setSettings({ ...settings, ocrLanguage: event.target.value })}
              onBlur={(event) =>
                update({ ocrLanguage: event.target.value.trim() || 'chi_sim+eng' })
              }
            />
            <p className="hint">
              简体中文和英文随安装包提供。语言和并行数更改后重启应用，新设置用于之后处理的截图。
            </p>
          </section>

          <section className="card-panel">
            <h3>OCR 并行数</h3>
            <input
              type="number"
              min={1}
              max={8}
              value={workerDraft ?? String(settings.ocrWorkers)}
              onChange={(event) => setWorkerDraft(event.target.value)}
              onBlur={() => {
                if (workerDraft === null) return;
                const parsed = Number(workerDraft);
                const ocrWorkers = Math.max(
                  1,
                  Math.min(
                    8,
                    Number.isFinite(parsed) && parsed ? Math.round(parsed) : settings.ocrWorkers,
                  ),
                );
                setWorkerDraft(null);
                if (ocrWorkers !== settings.ocrWorkers) {
                  setSettings({ ...settings, ocrWorkers });
                  void update({ ocrWorkers });
                }
              }}
            />
            <p className="hint">
              编辑完成后保存，重启后生效。最多同时处理 8 张截图，数值越大占用的 CPU 越多。
            </p>
          </section>

          <section className="card-panel">
            <h3>缩略图尺寸</h3>
            <div className="range-row">
              <input
                type="range"
                min={160}
                max={640}
                step={32}
                value={settings.thumbnailSize}
                onChange={(event) =>
                  setSettings({ ...settings, thumbnailSize: Number(event.target.value) })
                }
                onBlur={(event) =>
                  update({ thumbnailSize: Number((event.target as HTMLInputElement).value) })
                }
              />
              <span className="range-val">{settings.thumbnailSize}px</span>
            </div>
            <p className="hint">只影响新生成的缩略图，不会改动原始截图。</p>
          </section>

          <section className="card-panel">
            <h3>本地数据库</h3>
            <code className="dbpath">{settings.databaseLocation}</code>
            <p className="hint">索引、收藏和备注都保存在本机。</p>
          </section>
        </div>
      </div>
    </div>
  );
}
