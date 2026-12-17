export {};

declare module "@jahia/data-helper" {
  interface NodeChecksOptions {
    requiredPermission?: string | string[];
    requiredSitePermission?: string | string[];
    showOnNodeTypes?: string[];
    hideOnNodeTypes?: string[];
    requireModuleInstalledOnSite?: string | string[];
    showForPaths?: string[];
    hideForPaths?: string[];
  }

  export function useNodeChecks(
    variables: { path?: string; paths?: string[] },
    options: NodeChecksOptions,
  ): { checksResult?: boolean; loading?: boolean; error?: unknown };
}
