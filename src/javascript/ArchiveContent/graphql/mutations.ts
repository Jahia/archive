import { graphql } from "gql.tada";

export const CREATE_ARCHIVE_FOLDER = graphql(`
  mutation CreateArchiveFolder($parentPath: String!, $name: String!, $primaryNodeType: String!) {
    jcr(workspace: EDIT) {
      addNode(name: $name, parentPathOrId: $parentPath, primaryNodeType: $primaryNodeType) {
        uuid
        node {
          path
          name
        }
      }
    }
  }
`);

export const CREATE_FOLDER = graphql(`
  mutation CreateFolder($parentPath: String!, $name: String!) {
    jcr(workspace: EDIT) {
      addNode(
        name: $name
        parentPathOrId: $parentPath
        primaryNodeType: "jnt:archiveContentFolder"
      ) {
        uuid
        node {
          path
          name
        }
      }
    }
  }
`);

export const CREATE_CONTENT_FOLDER = graphql(`
  mutation CreateContentFolder($parentPath: String!, $name: String!) {
    jcr(workspace: EDIT) {
      addNode(name: $name, parentPathOrId: $parentPath, primaryNodeType: "jnt:contentFolder") {
        node {
          path
        }
      }
    }
  }
`);

export const MOVE_NODE = graphql(`
  mutation MoveNode($pathOrId: String!, $destParentPathOrId: String!, $destName: String) {
    jcr(workspace: EDIT) {
      moveNode(pathOrId: $pathOrId, destParentPathOrId: $destParentPathOrId, destName: $destName) {
        node {
          uuid
          path
          name
          primaryNodeType {
            name
          }
        }
      }
    }
  }
`);

// One alias per node in one request: one request is one JCR save, so the set changes whole or not at all
const aliases = (count: number, body: (i: number) => string) =>
  Array.from(
    { length: count },
    (_, i) => `n${i}: mutateNode(pathOrId: $id${i}) { ${body(i)} }`,
  ).join("\n");
const idVariables = (count: number) => Array.from({ length: count }, (_, i) => `$id${i}: String!`);

export type NodeSetResult = { jcr?: Record<string, unknown> | null };

export const buildSetArchiveMetadataMutation = (count: number) => `
  mutation SetArchiveMetadata(${[
    "$archived: String!",
    "$archivedAt: String!",
    "$archivedBy: String!",
    ...Array.from(
      { length: count },
      (_, i) => `$id${i}: String!, $originalPath${i}: String!, $originalParentId${i}: String!`,
    ),
  ].join(", ")}) {
    jcr(workspace: EDIT) {
      ${aliases(
        count,
        (i) => `addMixins(mixins: ["jmix:archived"])
        archived: mutateProperty(name: "archived") { setValue(value: $archived, type: BOOLEAN) }
        archivedAt: mutateProperty(name: "archivedAt") { setValue(value: $archivedAt, type: DATE) }
        archivedBy: mutateProperty(name: "archivedBy") { setValue(value: $archivedBy, type: WEAKREFERENCE) }
        originalPath: mutateProperty(name: "originalPath") { setValue(value: $originalPath${i}, type: STRING) }
        originalParentId: mutateProperty(name: "originalParentId") { setValue(value: $originalParentId${i}, type: STRING) }`,
      )}
    }
  }
`;

export const buildRemoveArchiveMetadataMutation = (count: number) => `
  mutation RemoveArchiveMetadata(${idVariables(count).join(", ")}) {
    jcr(workspace: EDIT) {
      ${aliases(count, () => 'removeMixins(mixins: ["jmix:archived"])')}
    }
  }
`;

export const buildLockMutation = (count: number, lock: boolean) => `
  mutation ${lock ? "LockNodes" : "UnlockNodes"}(${idVariables(count).join(", ")}) {
    jcr(workspace: EDIT) {
      ${aliases(count, () => (lock ? "lock" : "unlock"))}
    }
  }
`;
