import { useRef, useState } from 'react';
import { CircleCheck, FolderSync, LoaderCircle, Palette, TriangleAlert } from 'lucide-react';
import { strings } from '@/app/i18n';
import type { IccProfileResource } from '@/domain/project';

export function ColorProfileResources({
  profiles,
  relinkingProfileId,
  onRelink,
}: {
  profiles: readonly IccProfileResource[];
  relinkingProfileId: string | undefined;
  onRelink: (profileId: string, file: File) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [selectedProfileId, setSelectedProfileId] = useState<string>();
  return (
    <section className="property-section color-profile-resources">
      <div className="property-section-heading">
        <h3>{strings.profiles.title}</h3>
        <span>{strings.profiles.count(profiles.length)}</span>
      </div>
      <input
        ref={inputRef}
        className="visually-hidden"
        type="file"
        accept=".icc,.icm,application/vnd.iccprofile"
        aria-label={strings.profiles.chooseFile}
        onChange={(event) => {
          const file = event.currentTarget.files?.[0];
          if (file !== undefined && selectedProfileId !== undefined) {
            onRelink(selectedProfileId, file);
          }
          event.currentTarget.value = '';
          setSelectedProfileId(undefined);
        }}
      />
      {profiles.length === 0 ? (
        <p className="profile-resource-empty">
          <Palette size={16} />
          {strings.profiles.empty}
        </p>
      ) : (
        <ul className="profile-resource-list">
          {profiles.map((profile) => {
            const relinking = relinkingProfileId === profile.id;
            const missing = profile.relinkState === 'missing';
            return (
              <li key={profile.id}>
                <span className="profile-resource-status" data-missing={missing}>
                  {missing ? <TriangleAlert size={15} /> : <CircleCheck size={15} />}
                </span>
                <span className="profile-resource-copy">
                  <strong>{profile.name}</strong>
                  <small>
                    {strings.profiles.metadata(
                      profile.colorSpace.toUpperCase(),
                      profile.byteLength,
                    )}
                  </small>
                  <em>{missing ? strings.profiles.missing : strings.profiles.linked}</em>
                </span>
                {missing && (
                  <button
                    type="button"
                    disabled={relinkingProfileId !== undefined}
                    aria-label={strings.profiles.relink(profile.name)}
                    title={strings.profiles.relink(profile.name)}
                    onClick={() => {
                      setSelectedProfileId(profile.id);
                      inputRef.current?.click();
                    }}
                  >
                    {relinking ? (
                      <LoaderCircle className="spin" size={15} />
                    ) : (
                      <FolderSync size={15} />
                    )}
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}
      <p className="profile-resource-hint">{strings.profiles.relinkHint}</p>
    </section>
  );
}
