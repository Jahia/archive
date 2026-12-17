import { useNodeChecks } from "@jahia/data-helper";
import { Unarchive } from "@jahia/moonstone";
import { ComponentRendererContext, registry } from "@jahia/ui-extender";
import React, { useContext } from "react";
import { useApolloClient } from "react-apollo";

import RestoreDialog from "../dialogs/RestoreDialog";
import { refreshAfterMove } from "../utils/refresh";
import { useNotify } from "../utils/useNotify";
import type { ActionProps } from "./actionProps";

const DIALOG_KEY = "restoreArchiveDialog";

export const RestoreArchiveAction = ({
  path,
  render: Render,
  loading: Loading,
  ...otherProps
}: ActionProps) => {
  const componentRenderer = useContext(ComponentRendererContext);
  const client = useApolloClient();
  const notify = useNotify();
  const { checksResult, loading } = useNodeChecks(
    { path },
    {
      showOnNodeTypes: ["jmix:archived"],
      requiredPermission: ["unarchiveContent"],
      requireModuleInstalledOnSite: ["archive"],
    },
  );

  if (loading && Loading) {
    return <Loading {...otherProps} />;
  }

  if (!Render) {
    return null;
  }

  const openDialog = () => {
    if (!path) {
      return;
    }

    componentRenderer.render?.(DIALOG_KEY, RestoreDialog, {
      path,
      notify,
      onDone: () => refreshAfterMove(client, [path]),
      onClose: () => componentRenderer.destroy?.(DIALOG_KEY),
    });
  };

  // Never return null to hide: a jContent menu waits for every item that rendered Loading
  return (
    <Render {...otherProps} isVisible={!loading && Boolean(checksResult)} onClick={openDialog} />
  );
};

export const registerRestoreArchiveAction = () => {
  registry.addOrReplace("action", "restoreArchive", {
    targets: [
      "contentItemActions:998",
      "contentItemContextActions:998",
      "accordionContentActions:998",
    ],
    buttonIcon: <Unarchive />,
    buttonLabel: "archive:label.restoreArchive",
    isModal: true,
    component: RestoreArchiveAction,
  });
};

export default RestoreArchiveAction;
