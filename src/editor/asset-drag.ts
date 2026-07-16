export const ASSET_DRAG_MIME = 'application/x-print-imposition-asset-id';

export const writeAssetDragData = (dataTransfer: DataTransfer, assetId: string) => {
  dataTransfer.effectAllowed = 'copy';
  dataTransfer.setData(ASSET_DRAG_MIME, assetId);
};

export const hasAssetDragData = (dataTransfer: DataTransfer) =>
  Array.from(dataTransfer.types).includes(ASSET_DRAG_MIME);

export const readAssetDragData = (dataTransfer: DataTransfer) => {
  const assetId = dataTransfer.getData(ASSET_DRAG_MIME).trim();
  return assetId.length === 0 ? undefined : assetId;
};
