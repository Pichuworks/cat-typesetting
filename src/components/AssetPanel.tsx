import { useRef, useState } from 'react';
import {
  FolderSync,
  ImagePlus,
  Images,
  LoaderCircle,
  Square,
  Trash2,
  TriangleAlert,
  Upload,
  X,
} from 'lucide-react';
import { strings } from '@/app/i18n';
import type { AssetRecord, IccProfileResource } from '@/domain/project';
import { writeAssetDragData } from '@/editor/asset-drag';

export interface AssetPanelItem {
  asset: AssetRecord;
  objectUrl?: string;
  usedCount: number;
}

interface AssetPanelProps {
  open: boolean;
  drawer: boolean;
  assets: readonly AssetPanelItem[];
  lifecycle: 'disabled' | 'initializing' | 'ready' | 'error';
  importing: { completed: number; total: number; fileName: string } | undefined;
  message: string | undefined;
  profiles: readonly IccProfileResource[];
  inputProfileAssignments: Readonly<Record<string, string>>;
  onFiles: (files: File[]) => void;
  onRelinkAsset: (assetId: string, file: File) => void;
  onDeleteAsset: (assetId: string) => void;
  onChangeInputProfile: (assetId: string, profileId: string | undefined) => void;
  onCancelImport: () => void;
  onClose: () => void;
}

export function AssetPanel({
  open,
  drawer,
  assets,
  lifecycle,
  importing,
  message,
  profiles,
  inputProfileAssignments,
  onFiles,
  onRelinkAsset,
  onDeleteAsset,
  onChangeInputProfile,
  onCancelImport,
  onClose,
}: AssetPanelProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const relinkInputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [relinkAssetId, setRelinkAssetId] = useState<string>();
  const disabled = lifecycle === 'initializing' || lifecycle === 'error' || importing !== undefined;
  const acceptFiles = (list: FileList | null) => {
    if (list !== null && list.length > 0) onFiles(Array.from(list));
  };

  return (
    <aside
      className="side-panel asset-panel"
      data-open={open}
      aria-hidden={drawer && !open}
      inert={drawer && !open ? true : undefined}
      role="region"
      aria-label={strings.assets.title}
    >
      <div className="panel-chrome">
        <div>
          <h2>{strings.assets.title}</h2>
          <span>{strings.assets.count(assets.length)}</span>
        </div>
        <button
          className="panel-close"
          type="button"
          aria-label={strings.assets.close}
          title={strings.assets.close}
          onClick={onClose}
        >
          <X size={16} />
        </button>
      </div>
      <div className="asset-actions">
        <input
          ref={inputRef}
          className="visually-hidden"
          aria-label={strings.assets.chooseImportFile}
          type="file"
          accept="image/jpeg,image/png,image/tiff,.tif,.tiff"
          multiple
          onChange={(event) => {
            acceptFiles(event.currentTarget.files);
            event.currentTarget.value = '';
          }}
        />
        <input
          ref={relinkInputRef}
          className="visually-hidden"
          aria-label={strings.assets.chooseRelinkFile}
          type="file"
          accept="image/jpeg,image/png,image/tiff,.tif,.tiff"
          onChange={(event) => {
            const file = event.currentTarget.files?.[0];
            if (file !== undefined && relinkAssetId !== undefined) {
              onRelinkAsset(relinkAssetId, file);
            }
            event.currentTarget.value = '';
            setRelinkAssetId(undefined);
          }}
        />
        {importing === undefined ? (
          <button
            className="import-button"
            type="button"
            disabled={disabled}
            onClick={() => inputRef.current?.click()}
          >
            {lifecycle === 'initializing' ? (
              <LoaderCircle className="spinner" size={16} />
            ) : (
              <Upload size={16} />
            )}
            {lifecycle === 'initializing' ? strings.assets.initializing : strings.assets.import}
          </button>
        ) : (
          <button className="cancel-import-button" type="button" onClick={onCancelImport}>
            <Square size={14} fill="currentColor" />
            {strings.assets.cancelImport}
          </button>
        )}
      </div>
      {importing !== undefined && (
        <div className="asset-import-progress" role="status">
          <LoaderCircle className="spinner" size={15} />
          <span>
            {strings.assets.importing(importing.fileName, importing.completed + 1, importing.total)}
          </span>
        </div>
      )}
      {message !== undefined && (
        <p className="asset-error" role="alert">
          <TriangleAlert size={15} />
          {message}
        </p>
      )}
      <button
        className="asset-dropzone"
        data-dragging={dragging}
        type="button"
        disabled={disabled}
        onClick={() => inputRef.current?.click()}
        onDragEnter={() => setDragging(true)}
        onDragOver={(event) => event.preventDefault()}
        onDragLeave={() => setDragging(false)}
        onDrop={(event) => {
          event.preventDefault();
          setDragging(false);
          if (!disabled) acceptFiles(event.dataTransfer.files);
        }}
      >
        <ImagePlus size={20} />
        <strong>{strings.assets.dropTitle}</strong>
        <span>{strings.assets.dropHint}</span>
      </button>
      {assets.length === 0 ? (
        <div className="empty-assets">
          <Images size={28} strokeWidth={1.5} />
          <strong>{strings.assets.emptyTitle}</strong>
          <p>{strings.assets.emptyHint}</p>
        </div>
      ) : (
        <ul className="asset-list">
          {assets.map(({ asset, objectUrl, usedCount }) => (
            <li
              key={asset.id}
              data-relink-state={asset.relinkState}
              data-testid={`asset-${asset.id}`}
              draggable={!disabled && asset.relinkState === 'linked'}
              title={
                asset.relinkState === 'linked' ? strings.assets.dragAsset(asset.name) : undefined
              }
              onDragStart={(event) => {
                if (asset.relinkState !== 'linked') {
                  event.preventDefault();
                  return;
                }
                writeAssetDragData(event.dataTransfer, asset.id);
              }}
            >
              <span className="asset-thumbnail">
                {objectUrl === undefined ? <Images size={19} /> : <img src={objectUrl} alt="" />}
              </span>
              <span className="asset-details">
                <strong title={asset.name}>{asset.name}</strong>
                <small>{`${asset.widthPx} × ${asset.heightPx} px · ${asset.bitsPerSample ?? 8}-bit ${asset.colorModel?.toUpperCase() ?? ''}`}</small>
                <small>
                  {asset.embeddedPpiX !== undefined && asset.embeddedPpiY !== undefined
                    ? strings.assets.ppi(
                        asset.embeddedPpiX.toFixed(0),
                        asset.embeddedPpiY.toFixed(0),
                      )
                    : strings.assets.noPpi}
                </small>
                <em data-used={usedCount > 0}>
                  {asset.relinkState === 'missing'
                    ? strings.assets.missing
                    : usedCount > 0
                      ? strings.assets.used(usedCount)
                      : strings.assets.unused}
                </em>
                {asset.iccProfileResourceId !== undefined ? (
                  <small className="asset-input-profile-state">
                    {strings.assets.embeddedProfile}
                  </small>
                ) : (
                  <select
                    className="asset-input-profile-select"
                    aria-label={strings.assets.inputProfile(asset.name)}
                    value={inputProfileAssignments[asset.id] ?? ''}
                    disabled={disabled || asset.relinkState === 'missing'}
                    onChange={(event) =>
                      onChangeInputProfile(asset.id, event.currentTarget.value || undefined)
                    }
                  >
                    <option value="">
                      {asset.colorModel === 'cmyk'
                        ? strings.assets.cmykProfileRequired
                        : strings.assets.assumedProfile}
                    </option>
                    {profiles
                      .filter(
                        (profile) =>
                          profile.colorSpace === asset.colorModel &&
                          profile.relinkState === 'linked',
                      )
                      .map((profile) => (
                        <option key={profile.id} value={profile.id}>
                          {profile.name}
                        </option>
                      ))}
                  </select>
                )}
              </span>
              <span className="asset-item-actions">
                {asset.relinkState === 'missing' && (
                  <button
                    type="button"
                    disabled={disabled}
                    aria-label={strings.assets.relinkAsset(asset.name)}
                    title={strings.assets.relinkAsset(asset.name)}
                    onClick={() => {
                      setRelinkAssetId(asset.id);
                      relinkInputRef.current?.click();
                    }}
                  >
                    <FolderSync size={14} />
                  </button>
                )}
                <button
                  type="button"
                  disabled={disabled}
                  aria-label={strings.assets.deleteAsset(asset.name)}
                  title={strings.assets.deleteAsset(asset.name)}
                  onClick={() => onDeleteAsset(asset.id)}
                >
                  <Trash2 size={14} />
                </button>
              </span>
            </li>
          ))}
        </ul>
      )}
    </aside>
  );
}
