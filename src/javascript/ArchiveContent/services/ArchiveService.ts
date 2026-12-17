import {
  buildLockMutation,
  buildRemoveArchiveMetadataMutation,
  buildSetArchiveMetadataMutation,
  CREATE_ARCHIVE_FOLDER,
  CREATE_CONTENT_FOLDER,
  CREATE_FOLDER,
  MOVE_NODE,
  type NodeSetResult,
} from "../graphql/mutations";
import {
  CHECK_ARCHIVE_FOLDER,
  CHECK_PATH_EXISTS,
  GET_ARCHIVED_NODE_INFO,
  GET_ARCHIVED_SUBTREE,
  GET_CURRENT_USER,
  GET_FOLDER_ITEMS,
  GET_NODE_INFO,
  GET_NODE_PATH_BY_ID,
  GET_SITE_INFO,
  GET_SITE_LANGUAGES,
} from "../graphql/queries";
import {
  ArchiveError,
  executeGraphQL,
  executeGraphQLSilent,
  formatJCRDate,
  generateUniqueName,
  getArchiveDestinationPath,
  getArchiveFolderPath,
  getJContentContext,
  isNodeArchived,
  isNodePublished,
} from "../utils/archiveUtils";

export interface PublishedLanguage {
  language: string;
  isPublished: boolean;
}

export interface ArchiveEntry {
  uuid: string;
  originalPath: string;
  originalParentId: string;
}

export type NodeInfo = NonNullable<Awaited<ReturnType<ArchiveService["getNodeInfo"]>>>;

export interface ArchiveResult {
  success: boolean;
  reason?: string;
  nodeInfo?: NodeInfo;
  publishedLanguages?: PublishedLanguage[];
  locked?: boolean;
  originalPath?: string;
  archivePath?: string;
  destinationPath?: string;
}

export interface ArchiveCheck {
  canArchive: boolean;
  reason?: string;
  count?: number;
  error?: unknown;
  nodeInfo?: NodeInfo;
  publishedLanguages?: PublishedLanguage[];
  destinationPreview?: string;
}

export interface ArchiveOutcome {
  archived: Array<ArchiveResult & { path: string }>;
  notLocked: Array<ArchiveResult & { path: string }>;
  refused: Array<ArchiveResult & { path: string }>;
  failed: Array<{ path: string; error: unknown }>;
}

export interface RestoreResult {
  success: boolean;
  markerRemoved?: boolean;
  destinationPath?: string;
  error?: unknown;
}

interface PublicationNode {
  [alias: string]: { publicationStatus?: string | null } | null | undefined;
}

interface PublicationOfSubtree {
  jcr?: {
    nodeByPath?:
      | (PublicationNode & {
          descendants?: {
            pageInfo?: { totalCount: number; nodesCount: number };
            nodes?: PublicationNode[];
          };
        })
      | null;
  } | null;
}

const idVariables = (uuids: string[]) =>
  Object.fromEntries(uuids.map((uuid, i) => [`id${i}`, uuid]));

const parentOf = (path: string) => path.substring(0, path.lastIndexOf("/"));

const messageOf = (error: unknown) => (error instanceof Error ? error.message : "");

export class ArchiveService {
  async getNodeInfo(path: string) {
    // Without a language, displayName falls back to the node name
    const data = await executeGraphQL(GET_NODE_INFO, {
      path,
      language: getJContentContext().language,
    });
    return data.jcr?.nodeByPath;
  }

  async getSiteLanguages(path: string) {
    const data = await executeGraphQL(GET_SITE_LANGUAGES, { path });
    const languages = (data.jcr?.nodeByPath?.site?.languages?.values || []).filter(
      (l): l is string => Boolean(l),
    );

    if (languages.length === 0) {
      throw new Error(`Unable to determine the languages of the site owning ${path}`);
    }

    return languages;
  }

  async getPublishedLanguages(nodePath: string): Promise<PublishedLanguage[]> {
    const languages = await this.getSiteLanguages(nodePath);
    const statusFields = languages
      .map(
        (_, i) =>
          `l${i}: aggregatedPublicationInfo(language: $l${i}, subNodes: false, references: false) { publicationStatus }`,
      )
      .join("\n");
    const query = `
            query ArchivePublicationOfSubtree($path: String!, ${languages.map((_, i) => `$l${i}: String!`).join(", ")}) {
                jcr(workspace: EDIT) {
                    nodeByPath(path: $path) {
                        ${statusFields}
                        descendants(typesFilter: {types: ["jnt:content", "jnt:contentFolder", "jnt:page"], multi: ANY}) {
                            pageInfo {
                                totalCount
                                nodesCount
                            }
                            nodes {
                                ${statusFields}
                            }
                        }
                    }
                }
            }
        `;
    const variables: Record<string, string> = { path: nodePath };
    languages.forEach((language, i) => {
      variables[`l${i}`] = language;
    });

    const data = await executeGraphQL<PublicationOfSubtree>(query, variables);
    const node = data.jcr?.nodeByPath;
    if (!node) {
      throw new Error(`Unable to read the publication status of ${nodePath}`);
    }

    // descendants stops at 5000 nodes and still answers hasNextPage: false
    const pageInfo = node.descendants?.pageInfo;
    if (pageInfo && pageInfo.nodesCount < pageInfo.totalCount) {
      throw new ArchiveError(
        `Too much content under ${nodePath} to check its publication (${pageInfo.totalCount} items)`,
        "tooLarge",
        pageInfo.totalCount,
      );
    }

    const nodes: PublicationNode[] = [node, ...(node.descendants?.nodes || [])];
    return languages
      .map((language, i) => {
        const statuses = nodes.map((n) => n[`l${i}`]?.publicationStatus);
        if (statuses.some((status) => !status)) {
          throw new Error(`Unable to read the publication status of ${nodePath} in ${language}`);
        }

        return {
          language,
          isPublished: statuses.some((status) =>
            isNodePublished({ aggregatedPublicationInfo: { publicationStatus: status } }),
          ),
        };
      })
      .filter((entry) => entry.isPublished);
  }

  async getSiteInfo(path: string) {
    const data = await executeGraphQL(GET_SITE_INFO, { path });
    return data.jcr?.nodeByPath?.site;
  }

  async getCurrentUser() {
    const data = await executeGraphQL(GET_CURRENT_USER);
    return data.currentUser;
  }

  async checkPathExists(path: string) {
    try {
      const data = await executeGraphQLSilent(CHECK_PATH_EXISTS, { path });
      return Boolean(data.jcr?.nodeByPath);
    } catch (error) {
      if (!messageOf(error).includes("PathNotFoundException")) {
        console.warn("[ArchiveService] Unexpected error checking path existence:", error);
      }

      return false;
    }
  }

  async checkArchiveFolderExists(archiveFolderPath: string) {
    try {
      const data = await executeGraphQL(CHECK_ARCHIVE_FOLDER, { path: archiveFolderPath });
      return Boolean(data.jcr?.nodeByPath);
    } catch {
      return false;
    }
  }

  async createArchiveFolder(siteKey: string) {
    const data = await executeGraphQL(CREATE_ARCHIVE_FOLDER, {
      parentPath: `/sites/${siteKey}`,
      name: "Archives",
      primaryNodeType: "jnt:archiveContentFolder",
    });

    return data.jcr?.addNode;
  }

  async ensureFolder(parentPath: string, name: string) {
    const path = `${parentPath}/${name}`;
    if (await this.checkPathExists(path)) {
      return path;
    }

    await executeGraphQL(CREATE_FOLDER, { parentPath, name });
    if (!(await this.checkPathExists(path))) {
      throw new Error(`Failed to create the archive folder ${path}`);
    }

    return path;
  }

  async ensureDateFoldersExist(archiveFolderPath: string, date = new Date()) {
    const year = date.getFullYear().toString();
    const month = (date.getMonth() + 1).toString().padStart(2, "0");

    try {
      const yearPath = await this.ensureFolder(archiveFolderPath, year);
      return await this.ensureFolder(yearPath, month);
    } catch (error) {
      console.error("[ArchiveService] Error creating the date folders:", error);
      throw error;
    }
  }

  async getFolderItems(folderPath: string) {
    const data = await executeGraphQL(GET_FOLDER_ITEMS, { path: folderPath });
    const descendants = data.jcr?.nodeByPath?.descendants;
    if (!descendants) {
      throw new Error(`Unable to read the content of ${folderPath}`);
    }

    const totalCount = descendants.pageInfo.totalCount ?? 0;
    if ((descendants.pageInfo.nodesCount ?? 0) < totalCount) {
      throw new ArchiveError(
        `Too much content under ${folderPath} to archive it (${totalCount} items)`,
        "tooLarge",
        totalCount,
      );
    }

    return (descendants.nodes || []).flatMap((node) =>
      node?.parent?.isFolder
        ? [{ uuid: node.uuid, path: node.path, parentUuid: node.parent.uuid }]
        : [],
    );
  }

  async setArchiveMetadata(entries: ArchiveEntry[], userUuid: string) {
    const variables: Record<string, string> = {
      archived: "true",
      archivedAt: formatJCRDate(),
      archivedBy: userUuid,
    };
    entries.forEach((entry, i) => {
      variables[`id${i}`] = entry.uuid;
      variables[`originalPath${i}`] = entry.originalPath;
      variables[`originalParentId${i}`] = entry.originalParentId;
    });
    await executeGraphQL<NodeSetResult>(buildSetArchiveMetadataMutation(entries.length), variables);
  }

  async removeArchiveMetadata(uuids: string[]) {
    const result = await executeGraphQL<NodeSetResult>(
      buildRemoveArchiveMetadataMutation(uuids.length),
      idVariables(uuids),
    );

    if (!result?.jcr?.n0) {
      throw new Error("Failed to remove archived mixin");
    }
  }

  async setLocked(uuids: string[], lock: boolean) {
    if (uuids.length > 0) {
      await executeGraphQL<NodeSetResult>(
        buildLockMutation(uuids.length, lock),
        idVariables(uuids),
      );
    }
  }

  async rollbackArchiveMetadata(uuids: string[], cause: unknown) {
    try {
      await this.removeArchiveMetadata(uuids);
    } catch (rollbackError) {
      console.error(
        `[ArchiveService] Archive failed and the archive marker could not be removed from ${uuids.length} ` +
          "node(s) - they need clearing by hand.",
        { uuids, cause, rollbackError },
      );
    }
  }

  async moveNode(nodeUuid: string, destParentPath: string, originalName: string) {
    try {
      const result = await executeGraphQL(MOVE_NODE, {
        pathOrId: nodeUuid,
        destParentPathOrId: destParentPath,
        destName: null,
      });
      return result.jcr?.moveNode?.node;
    } catch (error) {
      const message = messageOf(error);
      if (message.includes("already exists") || message.includes("collision")) {
        const result = await executeGraphQL(MOVE_NODE, {
          pathOrId: nodeUuid,
          destParentPathOrId: destParentPath,
          destName: generateUniqueName(originalName),
        });
        return result.jcr?.moveNode?.node;
      }

      throw error;
    }
  }

  async ensureArchiveFolder(siteKey: string) {
    const archiveFolderPath = getArchiveFolderPath(siteKey);
    if (!(await this.checkArchiveFolderExists(archiveFolderPath))) {
      await this.createArchiveFolder(siteKey);
      if (!(await this.checkArchiveFolderExists(archiveFolderPath))) {
        throw new Error("Failed to create archive folder");
      }
    }

    return archiveFolderPath;
  }

  async archiveNode(nodePath: string): Promise<ArchiveResult> {
    try {
      const nodeInfo = await this.getNodeInfo(nodePath);
      if (!nodeInfo) {
        throw new Error("Node not found");
      }

      if (isNodeArchived(nodeInfo)) {
        return { success: false, reason: "alreadyArchived", nodeInfo };
      }

      // Checked again here: this write is reachable without the dialog
      const publishedLanguages = await this.getPublishedLanguages(nodePath);
      if (publishedLanguages.length > 0) {
        return { success: false, reason: "published", publishedLanguages, nodeInfo };
      }

      const siteInfo = await this.getSiteInfo(nodePath);
      if (!siteInfo) {
        throw new Error("Unable to determine site information");
      }

      const archiveFolderPath = await this.ensureArchiveFolder(siteInfo.name);
      const destinationPath = await this.ensureDateFoldersExist(archiveFolderPath);

      const currentUser = await this.getCurrentUser();
      if (!currentUser?.node?.uuid) {
        throw new Error("Unable to determine current user");
      }

      const originalPath = nodeInfo.path;
      const originalParentId = nodeInfo.parent?.uuid;
      if (!originalParentId) {
        throw new Error("Unable to determine the current parent of the content");
      }

      const isFolder = nodeInfo.primaryNodeType?.name === "jnt:contentFolder";
      const items = isFolder ? await this.getFolderItems(nodePath) : [];
      const entries: ArchiveEntry[] = [
        { uuid: nodeInfo.uuid, originalPath, originalParentId },
        ...items.map((item) => ({
          uuid: item.uuid,
          originalPath: item.path,
          originalParentId: item.parentUuid,
        })),
      ];
      const uuids = entries.map((entry) => entry.uuid);
      await this.setArchiveMetadata(entries, currentUser.node.uuid);

      let movedNode;
      try {
        movedNode = await this.moveNode(nodeInfo.uuid, destinationPath, nodeInfo.name);
      } catch (moveError) {
        await this.rollbackArchiveMetadata(uuids, moveError);
        throw moveError;
      }

      const archived = {
        success: true,
        originalPath,
        archivePath: movedNode?.path,
        destinationPath,
      };
      try {
        // Jahia locks are not deep: each item of a folder is locked on its own
        await this.setLocked(uuids, true);
      } catch (lockError) {
        console.error("[ArchiveService] Archived content could not be locked:", lockError);
        return { ...archived, locked: false };
      }

      return { ...archived, locked: true };
    } catch (error) {
      console.error("[ArchiveService] Archive operation failed:", error);
      throw error;
    }
  }

  async archiveNodes(
    nodePaths: string[],
    onProgress?: (done: number, total: number) => void,
  ): Promise<ArchiveOutcome> {
    const outcome: ArchiveOutcome = { archived: [], notLocked: [], refused: [], failed: [] };

    for (const [index, nodePath] of nodePaths.entries()) {
      try {
        // One at a time: two archives at once would race to create the date folders
        const result = await this.archiveNode(nodePath);
        if (result.success) {
          outcome.archived.push({ path: nodePath, ...result });
          if (result.locked === false) {
            outcome.notLocked.push({ path: nodePath, ...result });
          }
        } else {
          outcome.refused.push({ path: nodePath, ...result });
        }
      } catch (error) {
        outcome.failed.push({ path: nodePath, error });
      }

      onProgress?.(index + 1, nodePaths.length);
    }

    return outcome;
  }

  async validateArchive(nodePath: string): Promise<ArchiveCheck> {
    try {
      const nodeInfo = await this.getNodeInfo(nodePath);
      if (!nodeInfo) {
        return { canArchive: false, reason: "notFound" };
      }

      if (isNodeArchived(nodeInfo)) {
        return { canArchive: false, reason: "alreadyArchived", nodeInfo };
      }

      const publishedLanguages = await this.getPublishedLanguages(nodePath);
      if (publishedLanguages.length > 0) {
        return { canArchive: false, reason: "published", nodeInfo, publishedLanguages };
      }

      const siteInfo = await this.getSiteInfo(nodePath);
      if (!siteInfo) {
        throw new Error("Unable to determine site information");
      }

      return {
        canArchive: true,
        nodeInfo,
        destinationPreview: getArchiveDestinationPath(getArchiveFolderPath(siteInfo.name)),
      };
    } catch (error) {
      console.error("[ArchiveService] Validation failed:", error);
      const known = error instanceof ArchiveError ? error : undefined;
      return { canArchive: false, reason: known?.reason || "error", count: known?.count, error };
    }
  }

  async getArchiveInfo(nodePath: string) {
    try {
      const result = await executeGraphQL(GET_ARCHIVED_NODE_INFO, {
        path: nodePath,
        language: getJContentContext().language,
      });
      const node = result?.jcr?.nodeByPath;

      if (!node) {
        throw new Error(`Node not found at path: ${nodePath}`);
      }

      const isArchived = Boolean(node.mixinTypes?.some((m) => m?.name === "jmix:archived"));
      const properties = node.properties || [];
      const valueOf = (name: string) =>
        properties.find((p) => p?.name === name)?.value ?? undefined;
      const originalPath = valueOf("originalPath");
      const originalParentId = valueOf("originalParentId");

      // Looked up by id: the parent may have moved or been renamed since
      let originalParentPath: string | null | undefined = null;
      if (originalParentId) {
        try {
          const parentResult = await executeGraphQL(GET_NODE_PATH_BY_ID, {
            uuid: originalParentId,
          });
          originalParentPath = parentResult?.jcr?.nodeById?.path;
        } catch (e) {
          console.warn("[ArchiveService] Could not find original parent:", e);
        }
      }

      const archiveRoot = getArchiveFolderPath(node.path.split("/")[2]);
      if (
        originalParentPath &&
        (originalParentPath === archiveRoot || originalParentPath.startsWith(`${archiveRoot}/`))
      ) {
        originalParentPath = null;
      }

      const restoreTarget = await this.resolveRestoreTarget(originalParentPath, originalPath);

      return {
        isArchived,
        nodeInfo: {
          name: node.name,
          displayName: node.displayName,
          path: node.path,
          uuid: node.uuid,
          primaryNodeType: node.primaryNodeType?.name,
        },
        archived: valueOf("archived"),
        archivedAt: valueOf("archivedAt"),
        archivedBy: valueOf("archivedBy"),
        originalPath,
        originalParentId,
        originalParentPath: restoreTarget.path,
        foldersToCreate: restoreTarget.foldersToCreate,
      };
    } catch (error) {
      console.error("[ArchiveService] Failed to get archive info:", error);
      throw error;
    }
  }

  async resolveRestoreTarget(
    parentPath?: string | null,
    originalPath?: string | null,
  ): Promise<{ path: string | null; foldersToCreate: string[] }> {
    if (parentPath && (await this.checkPathExists(parentPath))) {
      return { path: parentPath, foldersToCreate: [] };
    }

    if (!originalPath) {
      return { path: null, foldersToCreate: [] };
    }

    const formerParent = parentOf(originalPath);
    const missing: string[] = [];
    let existing = formerParent;
    while (existing && !(await this.checkPathExists(existing))) {
      missing.unshift(existing);
      existing = parentOf(existing);
    }

    if (missing.length === 0) {
      return { path: formerParent, foldersToCreate: [] };
    }

    const contentsRoot = /^\/sites\/[^/]+\/contents/.exec(originalPath)?.[0];
    if (contentsRoot && (existing === contentsRoot || existing.startsWith(`${contentsRoot}/`))) {
      return { path: formerParent, foldersToCreate: missing };
    }

    return { path: null, foldersToCreate: [] };
  }

  async createContentFolders(paths: string[]) {
    for (const folderPath of paths) {
      await executeGraphQL(CREATE_CONTENT_FOLDER, {
        parentPath: parentOf(folderPath),
        name: folderPath.substring(folderPath.lastIndexOf("/") + 1),
      });
    }
  }

  async getArchivedSubtree(nodePath: string) {
    const data = await executeGraphQL(GET_ARCHIVED_SUBTREE, { path: nodePath });
    const node = data.jcr?.nodeByPath;
    if (!node) {
      throw new Error("Node not found");
    }

    return [node, ...(node.descendants?.nodes || [])].flatMap((n) =>
      n ? [{ uuid: n.uuid, locked: Boolean(n.lockOwner) }] : [],
    );
  }

  async relockAfterFailedRestore(nodePath: string, uuids: string[], cause: unknown) {
    try {
      await this.setLocked(uuids, true);
    } catch (relockError) {
      console.error(
        `[ArchiveService] Restore of ${nodePath} failed and the content could not be ` +
          "re-locked - it stays in the archive and is editable.",
        { cause, relockError },
      );
    }
  }

  async restoreNode(nodePath: string, targetParentPath: string): Promise<RestoreResult> {
    try {
      const nodeResult = await executeGraphQL(GET_NODE_INFO, { path: nodePath });
      const node = nodeResult?.jcr?.nodeByPath;
      if (!node) {
        throw new Error("Node not found");
      }

      if (!(await this.checkPathExists(targetParentPath))) {
        throw new Error("Target parent path does not exist");
      }

      const destExists = await this.checkPathExists(`${targetParentPath}/${node.name}`);
      const finalName = destExists ? generateUniqueName(node.name, 1, "restored") : node.name;

      // A locked node cannot be moved out of the archive
      const archived = await this.getArchivedSubtree(nodePath);
      const unlocked = archived.filter((n) => n.locked).map((n) => n.uuid);
      await this.setLocked(unlocked, false);

      let moveResult;
      try {
        moveResult = await executeGraphQL(MOVE_NODE, {
          pathOrId: nodePath,
          destParentPathOrId: targetParentPath,
          destName: finalName,
        });
      } catch (moveError) {
        await this.relockAfterFailedRestore(nodePath, unlocked, moveError);
        throw moveError;
      }

      const movedNode = moveResult?.jcr?.moveNode?.node;
      if (!movedNode) {
        const error = new Error("Failed to move node");
        await this.relockAfterFailedRestore(nodePath, unlocked, error);
        throw error;
      }

      try {
        await this.removeArchiveMetadata(archived.map((n) => n.uuid));
      } catch (mixinError) {
        console.error(
          "[ArchiveService] Restored content still carries the archive marker:",
          mixinError,
        );
        return { success: true, markerRemoved: false, destinationPath: movedNode.path };
      }

      return { success: true, markerRemoved: true, destinationPath: movedNode.path };
    } catch (error) {
      console.error("[ArchiveService] Restore failed:", error);
      return { success: false, error };
    }
  }
}

export default new ArchiveService();
