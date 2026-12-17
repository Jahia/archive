declare module "*.scss" {
  const classes: Record<string, string>;
  export default classes;
}

declare module "@jahia/react-material" {
  export function useNotifications():
    | { notify?: (message: string, options?: string[]) => void }
    | undefined;
}

declare module "@jahia/jcontent" {
  export function addContextMenuTargetToActions(target: string, actions: string[]): void;
}

declare module "@jahia/app-shell/bootstrap" {
  export function startAppShell(remotes: unknown, targetId: unknown): void;
}

interface JahiaReduxState {
  site?: string;
  language?: string;
  uilang?: string;
}

interface JahiaGlobal {
  reduxStore?: {
    getState?: () => JahiaReduxState;
    dispatch?: (action: { type: string; payload?: unknown }) => void;
  };
  jcontent?: { refetches?: { triggerRefetchAll?: () => void } };
  toastDispatcher?: { add?: (toast: { message: string; variant: string }) => void };
}

interface JahiaContextJsParameters {
  contextPath?: string;
  siteKey?: string;
  lang?: string;
  uilang?: string;
}

declare var jahia: JahiaGlobal | undefined;
declare var contextJsParameters: JahiaContextJsParameters | undefined;
declare var CE_API: { openPicker?: (options: Record<string, unknown>) => void } | undefined;
declare var appShell: { remotes: unknown; targetId: unknown } | undefined;
