import type { DB } from '@main/infrastructure/db/database';
import type { ScreenshotRepository } from '@main/infrastructure/db/ScreenshotRepository';
import { buildMatchExpression } from '@main/domain/SearchQuery';
import { toScreenshotDTO } from '@main/application/dto';
import { THUMB_PROTOCOL, FILE_PROTOCOL } from '@shared/constants';
import type { SearchRequest, SearchResult, SearchResultItem } from '@shared/ipc/contracts';

interface SearchRow {
  id: number;
  folder_id: number | null;
  path: string;
  filename: string;
  ocr_text: string;
  ocr_confidence: number | null;
  status: string;
  width: number | null;
  height: number | null;
  file_size: number;
  thumb_path: string | null;
  created_at: string | null;
  modified_at: string | null;
  indexed_at: string | null;
  is_favorite: number;
  note: string;
  snippet: string;
  rank: number;
}

function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, '\\$&');
}

function noteTerms(raw: string): string[] {
  return raw
    .replace(/"/g, ' ')
    .trim()
    .split(/\s+/)
    .map((term) => term.trim())
    .filter(Boolean);
}

export class SearchService {
  constructor(
    private readonly db: DB,
    private readonly repo: ScreenshotRepository,
  ) {}

  query(req: SearchRequest): SearchResult {
    const match = buildMatchExpression(req.q);

    // empty query -> recent
    if (!match) {
      const filter = {
        favoriteOnly: req.favoriteOnly,
        from: req.from,
        to: req.to,
        folderId: req.folderId,
      };
      const items = this.repo.recent(req.limit, req.offset, filter).map((r) => ({
        ...toScreenshotDTO(r),
        snippet: r.ocrText.slice(0, 160),
        rank: 0,
      }));
      return { items, total: this.repo.countDone(filter), query: req.q };
    }

    const terms = noteTerms(req.q);
    const noteConditions = terms.map((_, index) => `s.note LIKE @note${index} ESCAPE '\\'`);
    const noteMatch = noteConditions.length > 0 ? `(${noteConditions.join(' AND ')})` : '0';
    const filters: string[] = [`(f.rowid IS NOT NULL OR ${noteMatch})`];
    const params: Record<string, unknown> = { match, limit: req.limit, offset: req.offset };
    terms.forEach((term, index) => {
      params[`note${index}`] = `%${escapeLike(term)}%`;
    });
    if (req.from) {
      filters.push('s.modified_at >= @from');
      params.from = req.from;
    }
    if (req.to) {
      filters.push('s.modified_at <= @to');
      params.to = req.to;
    }
    if (typeof req.folderId === 'number') {
      filters.push('s.folder_id = @folderId');
      params.folderId = req.folderId;
    }
    if (req.favoriteOnly) filters.push('s.is_favorite = 1');
    const where = filters.join(' AND ');

    const total = (
      this.db
        .prepare(
          `WITH fts_matches AS (
             SELECT rowid
               FROM screenshots_fts
              WHERE screenshots_fts MATCH @match
           )
           SELECT COUNT(*) c FROM screenshots s
             LEFT JOIN fts_matches f ON f.rowid = s.id
            WHERE ${where}`,
        )
        .get(params) as { c: number }
    ).c;

    const rows = this.db
      .prepare(
        `WITH fts_matches AS (
             SELECT rowid,
                    snippet(screenshots_fts, 0, '[', ']', ' … ', 12) AS snippet,
                    bm25(screenshots_fts, 1.0, 0.5) AS rank
               FROM screenshots_fts
              WHERE screenshots_fts MATCH @match
           )
         SELECT s.*,
                CASE
                  WHEN f.rowid IS NULL THEN '备注：' || substr(s.note, 1, 160)
                  ELSE COALESCE(NULLIF(f.snippet, ''), substr(s.ocr_text, 1, 160))
                END AS snippet,
                CASE WHEN f.rowid IS NULL THEN 0.25 ELSE f.rank END AS rank
           FROM screenshots s
           LEFT JOIN fts_matches f ON f.rowid = s.id
          WHERE ${where}
          ORDER BY rank, s.modified_at DESC
          LIMIT @limit OFFSET @offset`,
      )
      .all(params) as SearchRow[];

    const items: SearchResultItem[] = rows.map((r) => ({
      id: r.id,
      path: r.path,
      filename: r.filename,
      ocrText: r.ocr_text,
      ocrConfidence: r.ocr_confidence,
      status: r.status,
      width: r.width,
      height: r.height,
      fileSize: r.file_size,
      thumbUrl: r.thumb_path ? `${THUMB_PROTOCOL}://item/${r.id}` : null,
      fileUrl: `${FILE_PROTOCOL}://item/${r.id}`,
      createdAt: r.created_at,
      modifiedAt: r.modified_at,
      indexedAt: r.indexed_at,
      isFavorite: r.is_favorite === 1,
      note: r.note ?? '',
      snippet: r.snippet,
      rank: r.rank,
    }));

    return { items, total, query: req.q };
  }
}
