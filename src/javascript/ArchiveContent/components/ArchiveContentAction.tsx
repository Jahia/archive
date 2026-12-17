import { useNodeChecks } from "@jahia/data-helper";
import { Archive } from "@jahia/moonstone";
import { ComponentRendererContext, registry } from "@jahia/ui-extender";
import React, { useContext } from "react";
import { useApolloClient } from "react-apollo";

import ArchiveDialog from "../dialogs/ArchiveDialog";
import { ARCHIVABLE_TYPES, NOT_ARCHIVABLE_PATHS } from "../utils/archiveUtils";
import { refreshAfterMove } from "../utils/refresh";
import { useNotify } from "../utils/useNotify";
import type { ActionProps } from "./actionProps";

const DIALOG_KEY = "archiveContentDialog";

export const ArchiveContentAction = ({
  path,
  paths,
  render: Render,
  loading: Loading,
  ...otherProps
}: ActionProps) => {
  const componentRenderer = useContext(ComponentRendererContext);
  const client = useApolloClient();
  const notify = useNotify();
  const { checksResult, loading } = useNodeChecks(paths ? { paths } : { path }, {
    showOnNodeTypes: ARCHIVABLE_TYPES,
    hideOnNodeTypes: ["jnt:archiveContentFolder", "jmix:archived"],
    hideForPaths: NOT_ARCHIVABLE_PATHS,
    requiredPermission: ["archiveContent"],
    requireModuleInstalledOnSite: ["archive"],
  });

  if (loading && Loading) {
    return <Loading {...otherProps} />;
  }

  if (!Render) {
    return null;
  }

  const openDialog = () => {
    componentRenderer.render?.(DIALOG_KEY, ArchiveDialog, {
      paths: paths || (path ? [path] : []),
      notify,
      onDone: (archivedPaths: string[]) => refreshAfterMove(client, archivedPaths),
      onClose: () => componentRenderer.destroy?.(DIALOG_KEY),
    });
  };

  // Never return null to hide: a jContent menu waits for every item that rendered Loading
  return (
    <Render {...otherProps} isVisible={!loading && Boolean(checksResult)} onClick={openDialog} />
  );
};

export const registerArchiveAction = () => {
  registry.addOrReplace("action", "archiveContent", {
    targets: [
      "contentItemActions:99",
      "contentItemContextActions:99",
      "accordionContentActions:99",
      "selectedContentActions:99",
    ],
    buttonIcon: <Archive />,
    buttonLabel: "archive:label.archiveContent",
    isModal: true,
    component: ArchiveContentAction,
  });
};

export default ArchiveContentAction;
