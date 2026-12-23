export interface AttachmentRef {
  id: string;
  taskId: string | null;
  url: string;
  storageKey: string;
  createdAt: Date;
}

export interface AttachmentSyncPlan {
  linkIds: string[];
  deleteIds: string[];
  deleteKeys: string[];
}

export interface AttachmentSyncOptions {
  // Unreferenced drafts uploaded before this instant are abandoned and get removed.
  staleBefore: Date;
  // Urls that a document of some other task still references: their row and file must stay.
  referencedElsewhere: Set<string>;
}

// `referencedUrls` are the image urls found in the task description and all its comments.
// Uploads are always created as unlinked drafts; they are linked once a saved document references
// them. A saved task's attachments that nothing references any more are removed, and so are
// drafts nobody ever referenced once they go stale.
export function planAttachmentSync(
  taskId: string,
  referencedUrls: string[],
  attachments: AttachmentRef[],
  { staleBefore, referencedElsewhere }: AttachmentSyncOptions,
): AttachmentSyncPlan {
  const referenced = new Set(referencedUrls);
  const linkIds = attachments
    .filter((a) => a.taskId === null && referenced.has(a.url))
    .map((a) => a.id);
  const orphans = attachments.filter(
    (a) =>
      !referenced.has(a.url) &&
      !referencedElsewhere.has(a.url) &&
      (a.taskId === taskId || (a.taskId === null && a.createdAt < staleBefore)),
  );
  return {
    linkIds,
    deleteIds: orphans.map((a) => a.id),
    deleteKeys: orphans.map((a) => a.storageKey),
  };
}
