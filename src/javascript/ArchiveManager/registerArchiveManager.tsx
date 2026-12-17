import { addContextMenuTargetToActions } from "@jahia/jcontent";
import { Archive, TableBodyCell, Typography } from "@jahia/moonstone";
import { registry } from "@jahia/ui-extender";
import React, { type ReactNode } from "react";
import { useTranslation } from "react-i18next";

import { ARCHIVE_FOLDER_NAME, formatDateTime } from "../ArchiveContent/utils/archiveUtils";
import { ArchivedNodesQueryHandler } from "./ArchivedNodesQueryHandler";

interface ArchiveRow {
  archivedBy?: { value?: string; refNode?: { name?: string; displayName?: string } };
}

interface CellProps {
  value?: string;
  cell: { getCellProps: () => Record<string, unknown> };
  column: { id: string; width?: string };
  row: { id: string; original?: ArchiveRow };
}

const ArchiveHeader = ({ column }: { column: { label: string } }) => {
  const { t } = useTranslation("archive");
  return <Typography weight="bold">{t(column.label)}</Typography>;
};

const archiveCell = ({
  body,
  title,
  cell,
  column,
  row,
}: CellProps & { body: ReactNode; title?: string }) => (
  <TableBodyCell
    key={row.id + column.id}
    {...cell.getCellProps()}
    width={column.width}
    data-cm-role={"table-content-list-cell-" + column.id}
  >
    <Typography title={title}>{body}</Typography>
  </TableBodyCell>
);

const DAY_FORMAT: Intl.DateTimeFormatOptions = { dateStyle: "medium" };

const typeColumn = {
  id: "archiveContentType",
  label: "label.archiveManager.table.type",
  accessor: "primaryNodeType.displayName",
  sortable: true,
  property: "primaryNodeType.displayName",
  Cell: (props: CellProps) =>
    archiveCell({ ...props, body: props.value || "-", title: props.value }),
  Header: ArchiveHeader,
  width: "120px",
};

const originalPathColumn = {
  id: "archiveOriginalPath",
  label: "label.archiveManager.table.originalPath",
  accessor: "originalPath.value",
  sortable: true,
  property: "originalPath.value",
  Cell: (props: CellProps) =>
    archiveCell({ ...props, body: props.value || "-", title: props.value }),
  Header: ArchiveHeader,
  width: "200px",
};

const dateCell = (props: CellProps) => {
  if (!props.value) {
    return archiveCell({ ...props, body: "-" });
  }

  return archiveCell({
    ...props,
    body: formatDateTime(props.value, DAY_FORMAT),
    title: formatDateTime(props.value, { dateStyle: "full", timeStyle: "medium" }),
  });
};

const createdColumn = {
  id: "archiveCreated",
  label: "label.archiveManager.table.created",
  accessor: "created.value",
  sortable: true,
  property: "created.value",
  Cell: dateCell,
  Header: ArchiveHeader,
  width: "125px",
};

const archivedAtColumn = {
  id: "archiveArchivedAt",
  label: "label.archiveManager.table.archivedAt",
  accessor: "archivedAt.value",
  sortable: true,
  property: "archivedAt.value",
  Cell: dateCell,
  Header: ArchiveHeader,
  width: "160px",
};

const archivedByColumn = {
  id: "archiveArchivedBy",
  label: "label.archiveManager.table.archivedBy",
  accessor: (row: ArchiveRow) =>
    row.archivedBy?.refNode?.displayName || row.archivedBy?.refNode?.name || row.archivedBy?.value,
  sortable: true,
  property: "archivedBy.refNode.displayName",
  Cell: (props: CellProps) => {
    const uuid = props.row?.original?.archivedBy?.value;
    return archiveCell({ ...props, body: props.value || "-", title: uuid });
  },
  Header: ArchiveHeader,
  width: "135px",
};

const registerArchiveManagerComponents = () => {
  const renderDefaultContentTrees = registry.get("accordionItem", "renderDefaultContentTrees");

  const accordionType = "accordionItem";
  const accordionKey = "archive";
  const accordionExists = registry.get(accordionType, accordionKey);

  if (!accordionExists) {
    const menuName = "archiveManagerContextMenu";
    const menuTarget = "archiveManagerContextMenuActions";
    const menuActionWithRenderer = registry.get("action", "menuAction");
    registry.add("action", menuName, menuActionWithRenderer, {
      menuTarget,
      menuItemProps: { isShowIcons: true },
    });
    addContextMenuTargetToActions(menuTarget, ["preview", "edit", "export", "restoreArchive"]);

    registry.add(accordionType, accordionKey, renderDefaultContentTrees, {
      targets: ["jcontent:70"],
      icon: <Archive />,
      label: "archive:label.archiveManager.name",
      appsTarget: "archive-manager",
      isEnabled: (siteKey: string) => siteKey !== "systemsite",
      rootPath: `/sites/{site}/${ARCHIVE_FOLDER_NAME}`,
      requiredPermission: "archiveContent",
      requireModuleInstalledOnSite: "archive",
      tableConfig: {
        queryHandler: ArchivedNodesQueryHandler,
        contextualMenu: menuName,
        header: { showStatus: false },
        columns: [
          "publicationStatus",
          "selection",
          "name",
          typeColumn,
          createdColumn,
          originalPathColumn,
          archivedAtColumn,
          archivedByColumn,
          "visibleActions",
        ],
        showHeader: true,
        typeFilter: ["jmix:archived", "jnt:content", "jnt:contentFolder"],
        viewSelector: undefined,
      },
      treeConfig: {
        hideRoot: true,
        rootLabel: "archive:label.archiveManager.name",
        icon: <Archive />,
        selectableTypes: ["jnt:archiveContentFolder", "jnt:contentFolder"],
        openableTypes: ["jnt:archiveContentFolder", "jnt:contentFolder"],
      },
    });
  }
};

export default registerArchiveManagerComponents;
