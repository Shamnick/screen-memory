// Runtime smoke test for Electron's Node ABI, SQLite FTS5, favorites, and notes.
// Run with Electron's node: ELECTRON_RUN_AS_NODE=1 npx electron scripts/smoke.cjs
try {
  const Database = require('better-sqlite3');
  const db = new Database(':memory:');
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');

  db.exec(`
    CREATE TABLE screenshots (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      path TEXT NOT NULL UNIQUE,
      filename TEXT NOT NULL,
      ocr_text TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'done',
      is_favorite INTEGER NOT NULL DEFAULT 0,
      note TEXT NOT NULL DEFAULT ''
    );
    CREATE VIRTUAL TABLE screenshots_fts USING fts5(
      ocr_text, filename, content='screenshots', content_rowid='id',
      tokenize='unicode61 remove_diacritics 2'
    );
    CREATE TRIGGER ai AFTER INSERT ON screenshots BEGIN
      INSERT INTO screenshots_fts(rowid, ocr_text, filename)
      VALUES (new.id, new.ocr_text, new.filename);
    END;
    CREATE TRIGGER au AFTER UPDATE ON screenshots BEGIN
      INSERT INTO screenshots_fts(screenshots_fts, rowid, ocr_text, filename)
      VALUES ('delete', old.id, old.ocr_text, old.filename);
      INSERT INTO screenshots_fts(rowid, ocr_text, filename)
      VALUES (new.id, new.ocr_text, new.filename);
    END;
  `);

  const insert = db.prepare(
    'INSERT INTO screenshots (path, filename, ocr_text) VALUES (?, ?, ?)',
  );
  insert.run('/a/aws.png', 'aws.png', 'unrelated content here');
  insert.run('/a/note.png', 'note.png', 'AWS timeout error connection refused');

  const rows = db
    .prepare(
      `SELECT s.filename,
              snippet(screenshots_fts, 0, '[', ']', '…', 8) AS snip,
              bm25(screenshots_fts, 1.0, 0.5) AS rank
         FROM screenshots_fts
         JOIN screenshots s ON s.id = screenshots_fts.rowid
        WHERE screenshots_fts MATCH ?
        ORDER BY rank`,
    )
    .all('aws* AND timeout*');
  const matchOk = rows.length === 1 && rows[0].filename === 'note.png';

  const phrase = db
    .prepare(
      `SELECT s.filename FROM screenshots_fts
         JOIN screenshots s ON s.id = screenshots_fts.rowid
        WHERE screenshots_fts MATCH ?`,
    )
    .all('"connection refused"');
  const phraseOk = phrase.length === 1 && phrase[0].filename === 'note.png';

  const update = db.prepare('UPDATE screenshots SET is_favorite = ?, note = ? WHERE id = ?');
  update.run(1, '需要报销', 2);
  const saved = db.prepare('SELECT is_favorite, note FROM screenshots WHERE id = ?').get(2);
  const metadataOk = saved.is_favorite === 1 && saved.note === '需要报销';

  console.log(JSON.stringify({ rows, phrase, saved }));
  db.close();
  const ok = matchOk && phraseOk && metadataOk;
  console.log(ok ? 'SMOKE_OK' : 'SMOKE_FAIL');
  process.exit(ok ? 0 : 1);
} catch (err) {
  console.error('SMOKE_ERROR', err);
  process.exit(1);
}
