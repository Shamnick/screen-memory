/** Cross-process constants. No Node/DOM APIs. */

export const SUPPORTED_EXTENSIONS = [
  '.png',
  '.jpg',
  '.jpeg',
  '.webp',
  '.bmp',
  '.tiff',
  '.tif',
  '.gif',
] as const;

export const DEFAULTS = {
  ocrLanguage: 'chi_sim+eng',
  thumbnailSize: 480,
  searchPageSize: 50,
  searchDebounceMs: 120,
  maxRetries: 3,
  ocrWorkers: 2,
} as const;

export const THUMB_PROTOCOL = 'screen-thumb';
export const FILE_PROTOCOL = 'screen-file';

export type ProcessingStatus = 'pending' | 'processing' | 'done' | 'failed';

export function isSupportedExtension(ext: string): boolean {
  return (SUPPORTED_EXTENSIONS as readonly string[]).includes(ext.toLowerCase());
}
