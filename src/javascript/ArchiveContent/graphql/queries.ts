import { graphql } from "gql.tada";

const SimpleCoreNodeFields = graphql(`
  fragment SimpleCoreNodeFields on JCRNode @_unmask {
    workspace
    uuid
    path
    name
  }
`);

export const CoreNodeFields = graphql(
  `
    fragment CoreNodeFields on JCRNode @_unmask {
      ...SimpleCoreNodeFields
      primaryNodeType {
        name
        supertypes {
          name
        }
      }
      mixinTypes {
        name
      }
    }
  `,
  [SimpleCoreNodeFields],
);

export const GET_NODE_INFO = graphql(
  `
    query GetNodeInfo($path: String!, $language: String) {
      jcr(workspace: EDIT) {
        nodeByPath(path: $path) {
          ...CoreNodeFields
          displayName(language: $language)
          parent {
            ...SimpleCoreNodeFields
          }
          site {
            languages: property(name: "j:languages") {
              values
            }
          }
          properties {
            name
            value
          }
          archivedProp: property(name: "archived") {
            value
          }
        }
      }
    }
  `,
  [CoreNodeFields, SimpleCoreNodeFields],
);

export const GET_SITE_LANGUAGES = graphql(`
  query GetSiteLanguages($path: String!) {
    jcr(workspace: EDIT) {
      nodeByPath(path: $path) {
        site {
          languages: property(name: "j:languages") {
            values
          }
        }
      }
    }
  }
`);

export const CHECK_ARCHIVE_FOLDER = graphql(
  `
    query CheckArchiveFolder($path: String!) {
      jcr(workspace: EDIT) {
        nodeByPath(path: $path) {
          ...CoreNodeFields
        }
      }
    }
  `,
  [CoreNodeFields],
);

export const GET_CURRENT_USER = graphql(`
  query GetCurrentUser {
    currentUser {
      name
      node {
        uuid
        path
      }
    }
  }
`);

export const CHECK_PATH_EXISTS = graphql(
  `
    query CheckPathExists($path: String!) {
      jcr(workspace: EDIT) {
        nodeByPath(path: $path) {
          ...CoreNodeFields
        }
      }
    }
  `,
  [CoreNodeFields],
);

export const GET_SITE_INFO = graphql(
  `
    query GetSiteInfo($path: String!) {
      jcr(workspace: EDIT) {
        nodeByPath(path: $path) {
          ...CoreNodeFields
          site {
            name
            path
          }
        }
      }
    }
  `,
  [CoreNodeFields],
);

export const GET_ARCHIVED_NODE_INFO = graphql(
  `
    query GetArchivedNodeInfo($path: String!, $language: String) {
      jcr(workspace: EDIT) {
        nodeByPath(path: $path) {
          ...CoreNodeFields
          displayName(language: $language)
          properties {
            name
            value
          }
        }
      }
    }
  `,
  [CoreNodeFields],
);

export const GET_NODE_PATH_BY_ID = graphql(`
  query GetNodeById($uuid: String!) {
    jcr(workspace: EDIT) {
      nodeById(uuid: $uuid) {
        path
      }
    }
  }
`);

export const GET_FOLDER_ITEMS = graphql(`
  query ArchiveFolderItems($path: String!) {
    jcr(workspace: EDIT) {
      nodeByPath(path: $path) {
        descendants(typesFilter: { types: ["jnt:content", "jnt:contentFolder"], multi: ANY }) {
          pageInfo {
            totalCount
            nodesCount
          }
          nodes {
            uuid
            path
            parent {
              uuid
              isFolder: isNodeType(type: { types: ["jnt:contentFolder"] })
            }
          }
        }
      }
    }
  }
`);

export const GET_ARCHIVED_SUBTREE = graphql(`
  query ArchivedSubtree($path: String!) {
    jcr(workspace: EDIT) {
      nodeByPath(path: $path) {
        uuid
        lockOwner: property(name: "jcr:lockOwner") {
          value
        }
        descendants(typesFilter: { types: ["jmix:archived"] }) {
          nodes {
            uuid
            lockOwner: property(name: "jcr:lockOwner") {
              value
            }
          }
        }
      }
    }
  }
`);
