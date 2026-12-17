import { print } from "@0no-co/graphql.web";
import type { TadaDocumentNode } from "gql.tada";
import type { TFunction } from "i18next";

export const ARCHIVE_FOLDER_NAME = "Archives";

export const getArchiveFolderPath = (siteKey: string) => `/sites/${siteKey}/${ARCHIVE_FOLDER_NAME}`;

export const ARCHIVABLE_TYPES = [
  "jnt:page",
  "jmix:editorialContent",
  "jnt:contentFolder",
  "jmix:archivable",
];

export const NOT_ARCHIVABLE_PATHS = [
  "^/sites/[^/]+/home/?$",
  "^/sites/[^/]+/contents/?$",
  `^/sites/[^/]+/${ARCHIVE_FOLDER_NAME}(/.*)?$`,
];

export class ArchiveError extends Error {
  reason: string;
  count?: number;

  constructor(message: string, reason: string, count?: number) {
    super(message);
    this.reason = reason;
    this.count = count;
  }
}

export const getJContentContext = () => {
  const state = globalThis.jahia?.reduxStore?.getState?.() || {};
  return {
    site: state.site || globalThis.contextJsParameters?.siteKey,
    language: state.language || globalThis.contextJsParameters?.lang,
    uilang: state.uilang || globalThis.contextJsParameters?.uilang,
  };
};

export const formatArchiveDatePath = (date = new Date()) => ({
  year: date.getFullYear().toString(),
  month: (date.getMonth() + 1).toString().padStart(2, "0"),
});

export const getArchiveDestinationPath = (archiveFolderPath: string, date = new Date()) => {
  const { year, month } = formatArchiveDatePath(date);
  return `${archiveFolderPath}/${year}/${month}`;
};

export const extractSiteKeyFromPath = (path?: string | null) => {
  if (!path) {
    return null;
  }

  const match = /^\/(?:sites\/)?([^/]+)/.exec(path);
  return match ? match[1] : null;
};

interface PublicationInfoHolder {
  aggregatedPublicationInfo?: { publicationStatus?: string | null } | null;
  isPublished?: { value?: string | boolean | null } | null;
}

export const isNodePublished = (nodeInfo?: PublicationInfoHolder | null) => {
  if (!nodeInfo) {
    return false;
  }

  const status = nodeInfo.aggregatedPublicationInfo?.publicationStatus;
  if (status === "PUBLISHED" || status === "MODIFIED") {
    return true;
  }

  return nodeInfo.isPublished?.value === "true" || nodeInfo.isPublished?.value === true;
};

interface ArchiveMarkerHolder {
  mixinTypes?: ReadonlyArray<{ name: string | null } | null> | null;
  archivedProp?: { value?: string | boolean | null } | null;
}

export const isNodeArchived = (nodeInfo?: ArchiveMarkerHolder | null) => {
  if (!nodeInfo) {
    return false;
  }

  const hasArchivedMixin = Boolean(
    nodeInfo.mixinTypes?.some((mixin) => mixin?.name === "jmix:archived"),
  );
  const archivedProp =
    nodeInfo.archivedProp?.value === "true" || nodeInfo.archivedProp?.value === true;
  return hasArchivedMixin || archivedProp;
};

export const generateUniqueName = (originalName: string, attempt = 1, label = "archived") =>
  attempt === 1 ? `${originalName}-${label}-${Date.now()}` : `${originalName}-${label}-${attempt}`;

// Intl throws RangeError on Jahia's underscore form (zh_CN)
export const toLanguageTag = (language?: string | null) => (language || "en").replace("_", "-");

const DEFAULT_DATE_FORMAT: Intl.DateTimeFormatOptions = { dateStyle: "medium", timeStyle: "short" };

export const formatDateTime = (
  value?: string | null,
  options: Intl.DateTimeFormatOptions = DEFAULT_DATE_FORMAT,
) => {
  if (!value) {
    return "";
  }

  try {
    return new Intl.DateTimeFormat(toLanguageTag(getJContentContext().uilang), options).format(
      new Date(value),
    );
  } catch (error) {
    console.warn("[ArchiveContent] Date not formatted in the UI language:", error);
    return new Date(value).toLocaleString();
  }
};

export const formatJCRDate = (date = new Date()) => date.toISOString();

export const describeError = (t: TFunction, error?: unknown) => {
  console.error("[ArchiveContent] Error:", error);
  const message = error instanceof Error ? error.message : "";

  if (message.includes("permission") || message.includes("denied")) {
    return t("archive:error.permission");
  }

  if (message.includes("not found") || message.includes("PathNotFoundException")) {
    return t("archive:error.notFound");
  }

  if (message.includes("locked")) {
    return t("archive:error.locked");
  }

  return message
    ? t("archive:error.withDetail", { detail: message })
    : t("archive:error.unexpected");
};

type Variables = Record<string, unknown>;

const postGraphQL = async (
  query: string | TadaDocumentNode<unknown, Variables>,
  variables: Variables,
  logErrors: boolean,
) => {
  const response = await fetch(
    `${globalThis.contextJsParameters?.contextPath || ""}/modules/graphql`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ query: typeof query === "string" ? query : print(query), variables }),
    },
  );

  const result = await response.json();

  if (result.errors) {
    if (logErrors) {
      console.error("[ArchiveContent] GraphQL errors:", result.errors);
    }

    throw new Error(result.errors[0]?.message || "GraphQL query failed");
  }

  return result.data;
};

export function executeGraphQL<R, V extends Variables>(
  query: TadaDocumentNode<R, V>,
  variables?: V,
): Promise<R>;
export function executeGraphQL<R>(query: string, variables?: Variables): Promise<R>;
export function executeGraphQL(
  query: string | TadaDocumentNode<unknown, Variables>,
  variables: Variables = {},
) {
  return postGraphQL(query, variables, true);
}

export function executeGraphQLSilent<R, V extends Variables>(
  query: TadaDocumentNode<R, V>,
  variables?: V,
): Promise<R>;
export function executeGraphQLSilent<R>(query: string, variables?: Variables): Promise<R>;
export function executeGraphQLSilent(
  query: string | TadaDocumentNode<unknown, Variables>,
  variables: Variables = {},
) {
  return postGraphQL(query, variables, false);
}
