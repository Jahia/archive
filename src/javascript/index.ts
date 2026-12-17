// Only when jahia-ui-root is the host. The dynamic import lets the remote container initialise first.
const appShell = await import("@jahia/app-shell/bootstrap");

(globalThis as unknown as { jahia: unknown }).jahia = appShell;
appShell.startAppShell(globalThis.appShell?.remotes, globalThis.appShell?.targetId);

export default appShell;
