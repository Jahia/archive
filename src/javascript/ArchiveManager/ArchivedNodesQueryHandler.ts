import { registry } from "@jahia/ui-extender";
import { graphql } from "gql.tada";
import type { DocumentNode } from "graphql";

import { ArchivedNodesQuery } from "./ArchivedNodesQueryHandler.gql-queries";

interface QueryHandler {
  getQuery: (...args: unknown[]) => DocumentNode;
  getQueryVariables: (...args: unknown[]) => Record<string, unknown>;
  getResults: (...args: unknown[]) => unknown;
  structureData: (...args: unknown[]) => unknown;
  isStructured?: (...args: unknown[]) => boolean;
  getTreeParams?: (...args: unknown[]) => unknown;
  structureTreeEntries?: (...args: unknown[]) => unknown;
  getFragments?: () => unknown[];
}

interface TableParams {
  path: string;
  lang: string;
  uilang: string;
  pagination: { currentPage: number; pageSize: number };
  sort: { orderBy?: string; order?: string };
}

interface ChildrenResult {
  nodes?: unknown[];
  pageInfo?: { totalCount: number; nodesCount: number };
}

// Spread into the ...node placeholder of jContent's query, whose operation declares $displayLanguage
const ArchiveFieldsFragment = {
  gql: graphql(`
    fragment ArchiveFields on JCRNode {
      originalPath: property(name: "originalPath") {
        value
      }
      archivedAt: property(name: "archivedAt") {
        value
      }
      archivedBy: property(name: "archivedBy") {
        value
        refNode {
          name
          displayName(language: $displayLanguage)
        }
      }
    }
  `),
  applyFor: "node",
};

// Read when the table queries: jContent may register its accordions after this module
const hostHandler = () =>
  (
    registry.get("accordionItem", "content-folders") as
      | { tableConfig?: { queryHandler?: QueryHandler } }
      | undefined
  )?.tableConfig?.queryHandler;

const LegacyArchivedNodesQueryHandler: QueryHandler = {
  getQuery: () => ArchivedNodesQuery,
  getQueryVariables: (...args) => {
    const { path, lang, uilang, pagination, sort } = args[0] as TableParams;
    return {
      path,
      language: lang,
      displayLanguage: uilang,
      offset: pagination.currentPage * pagination.pageSize,
      limit: pagination.pageSize,
      fieldSorter: sort.orderBy
        ? {
            sortType: sort.order === "DESC" ? "DESC" : "ASC",
            fieldName: sort.orderBy,
            ignoreCase: true,
          }
        : null,
    };
  },
  getResults: (...args) => {
    const data = args[0] as { jcr?: { nodeByPath?: { children?: ChildrenResult } } } | undefined;
    return (
      data?.jcr?.nodeByPath?.children || { nodes: [], pageInfo: { totalCount: 0, nodesCount: 0 } }
    );
  },
  structureData: (...args) => {
    const result = args[1] as ChildrenResult | undefined;
    return { ...result, nodes: result?.nodes || [] };
  },
  isStructured: () => false,
};

const handler = () => hostHandler() || LegacyArchivedNodesQueryHandler;

export const ArchivedNodesQueryHandler: QueryHandler = {
  getQuery: (...args) => handler().getQuery(...args),
  getQueryVariables: (...args) => handler().getQueryVariables(...args),
  getResults: (...args) => handler().getResults(...args),
  structureData: (...args) => handler().structureData(...args),
  isStructured: (...args) => handler().isStructured?.(...args) ?? false,
  getTreeParams: (...args) => handler().getTreeParams?.(...args) ?? null,
  structureTreeEntries: (...args) => handler().structureTreeEntries?.(...args) ?? args[0],
  // A fragment the query never spreads is a GraphQL error: only jContent's query takes this one
  getFragments: () => {
    const host = hostHandler();
    return host ? [...(host.getFragments?.() || []), ArchiveFieldsFragment] : [];
  },
};
