import type { RenderProfileReference } from '@/rendering';
import type { RenderPlan } from '@/rendering';
import { loadAssetBlob, loadProfileBlob } from '@/persistence/blob-repository';
import type { StudioDatabase } from '@/persistence/database';
import type { ProfessionalRenderJob, RenderBinaryResource } from './professional-render.types';

const blobBytes = async (blob: Blob | undefined, label: string) => {
  if (blob === undefined) throw new Error(`渲染资源缺失：${label}`);
  return new Uint8Array(await blob.arrayBuffer());
};

const resourceReferences = (plan: RenderPlan) => {
  const references: RenderProfileReference[] = [plan.colorManagement.outputProfile];
  plan.images.forEach((image) => references.push(image.inputProfile.reference));
  return references.filter(
    (reference, index, all): reference is Extract<RenderProfileReference, { kind: 'resource' }> =>
      reference.kind === 'resource' &&
      all.findIndex(
        (candidate) =>
          candidate.kind === 'resource' && candidate.resourceId === reference.resourceId,
      ) === index,
  );
};

/** Load exactly the original and ICC bytes named by an immutable RenderPlan. */
export async function loadProfessionalRenderJob(
  database: StudioDatabase,
  plan: RenderPlan,
): Promise<ProfessionalRenderJob> {
  const assetOperations = plan.images.filter(
    (image, index, all) =>
      all.findIndex((candidate) => candidate.assetId === image.assetId) === index,
  );
  const assets: RenderBinaryResource[] = await Promise.all(
    assetOperations.map(async (image) => ({
      id: image.assetId,
      bytes: await blobBytes(
        await loadAssetBlob(database, image.assetBlobKey),
        `原始图片 ${image.assetId}`,
      ),
    })),
  );
  const profiles: RenderBinaryResource[] = await Promise.all(
    resourceReferences(plan).map(async (reference) => ({
      id: reference.resourceId,
      bytes: await blobBytes(
        await loadProfileBlob(database, reference.blobKey),
        `ICC ${reference.resourceId}`,
      ),
    })),
  );
  return { plan, assets, profiles };
}
