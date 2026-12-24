/** IPC channel names. */
export const CH = {
  // renderer -> main
  searchQuery: 'search:query',
  itemGet: 'item:get',
  itemReveal: 'item:reveal',
  itemOpen: 'item:open',
  itemCopyPath: 'item:copyPath',
  itemCopyValue: 'item:copyValue',
  itemReindex: 'item:reindex',
  itemRemove: 'item:remove',
  itemSetFavorite: 'item:setFavorite',
  itemSaveNote: 'item:saveNote',
  itemCopyText: 'item:copyText',
  settingsGet: 'settings:get',
  settingsUpdate: 'settings:update',
  folderAdd: 'folders:add',
  folderRemove: 'folders:remove',
  folderPick: 'folders:pick',
  indexStatus: 'index:status',
  indexRescan: 'index:rescan',

  // main -> renderer
  indexingProgress: 'indexing:progress',
  itemAdded: 'item:added',
  itemUpdated: 'item:updated',
  itemRemoved: 'item:removed',
} as const;

export type RequestChannel =
  | typeof CH.searchQuery
  | typeof CH.itemGet
  | typeof CH.itemReveal
  | typeof CH.itemOpen
  | typeof CH.itemCopyPath
  | typeof CH.itemCopyValue
  | typeof CH.itemReindex
  | typeof CH.itemRemove
  | typeof CH.itemSetFavorite
  | typeof CH.itemSaveNote
  | typeof CH.itemCopyText
  | typeof CH.settingsGet
  | typeof CH.settingsUpdate
  | typeof CH.folderAdd
  | typeof CH.folderRemove
  | typeof CH.folderPick
  | typeof CH.indexStatus
  | typeof CH.indexRescan;

export type EventChannel =
  | typeof CH.indexingProgress
  | typeof CH.itemAdded
  | typeof CH.itemUpdated
  | typeof CH.itemRemoved;
