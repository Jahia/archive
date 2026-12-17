import {
  Button,
  Loader,
  Modal,
  ModalBody,
  ModalFooter,
  ModalHeader,
  Typography,
} from "@jahia/moonstone";
import React, { type ReactNode, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";

import ArchiveService from "../services/ArchiveService";
import { describeError, formatDateTime, getJContentContext } from "../utils/archiveUtils";
import type { Notify } from "../utils/useNotify";

import styles from "./ArchiveDialogs.scss";

type ArchiveInfo = Awaited<ReturnType<typeof ArchiveService.getArchiveInfo>>;

const Line = ({ label, value }: { label: string; value?: ReactNode }) => (
  <Typography>
    {label} <span className={styles.path}>{value}</span>
  </Typography>
);

interface RestoreDialogProps {
  path: string;
  notify: Notify;
  onDone: (restoredPath?: string) => void;
  onClose: () => void;
}

export const RestoreDialog = ({ path, notify, onDone, onClose }: RestoreDialogProps) => {
  const { t } = useTranslation("archive");
  const [phase, setPhase] = useState<"loading" | "ready" | "running">("loading");
  const [info, setInfo] = useState<ArchiveInfo | null>(null);
  const [chosenParent, setChosenParent] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const archiveInfo = await ArchiveService.getArchiveInfo(path);
        if (!cancelled) {
          setInfo(archiveInfo);
          setPhase("ready");
        }
      } catch (error) {
        if (!cancelled) {
          notify(describeError(t, error), "error");
          onClose();
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [path, notify, onClose, t]);

  const target = chosenParent || info?.originalParentPath || null;
  const foldersToCreate = chosenParent ? [] : info?.foldersToCreate || [];
  const isFolder = info?.nodeInfo?.primaryNodeType === "jnt:contentFolder";
  const canPick = Boolean(globalThis.CE_API?.openPicker);

  const pickLocation = () => {
    const { site, uilang } = getJContentContext();
    globalThis.CE_API?.openPicker?.({
      type: "editorial",
      initialSelectedItem: [],
      site,
      lang: uilang,
      isMultiple: false,
      setValue: ([selected]: Array<{ path?: string } | undefined> = []) => {
        if (selected?.path) {
          setChosenParent(selected.path);
        }
      },
    });
  };

  const restore = async () => {
    setPhase("running");
    if (foldersToCreate.length > 0) {
      try {
        await ArchiveService.createContentFolders(foldersToCreate);
      } catch (error) {
        notify(describeError(t, error), "error");
        setPhase("ready");
        return;
      }
    }

    if (!target) {
      setPhase("ready");
      return;
    }

    const result = await ArchiveService.restoreNode(path, target);
    if (result.success) {
      if (result.markerRemoved === false) {
        notify(
          t("archive:notification.restoredStillMarked", { path: result.destinationPath }),
          "warning",
        );
      } else {
        notify(t("archive:notification.restored", { path: result.destinationPath }), "success");
      }

      onDone(result.destinationPath);
      onClose();
    } else {
      notify(describeError(t, result.error), "error");
      setPhase("ready");
    }
  };

  const close = () => {
    if (phase !== "running") {
      onClose();
    }
  };

  const renderBody = () => {
    if (phase === "loading" || !info) {
      return (
        <div className={styles.waiting}>
          <Loader size="small" />
          <Typography>{t("archive:dialog.loading")}</Typography>
        </div>
      );
    }

    const archivedAt = formatDateTime(info.archivedAt) || t("archive:dialog.unknown");
    return (
      <>
        <Typography>{t("archive:dialog.message.restore.confirm")}</Typography>
        <section className={styles.section}>
          <Typography weight="bold">{t("archive:dialog.section.contentInfo")}</Typography>
          <Line
            label={t("archive:dialog.label.name")}
            value={info.nodeInfo?.displayName || info.nodeInfo?.name}
          />
          <Line label={t("archive:dialog.label.currentPath")} value={info.nodeInfo?.path} />
          <Line label={t("archive:dialog.label.archivedAt")} value={archivedAt} />
          <Line
            label={t("archive:dialog.label.originalPath")}
            value={info.originalPath || t("archive:dialog.unknown")}
          />
        </section>
        <section className={styles.section}>
          <Typography weight="bold">{t("archive:dialog.section.restoreDestination")}</Typography>
          {target ? (
            <>
              <Line
                label={
                  chosenParent
                    ? t("archive:dialog.label.selectedLocation")
                    : t("archive:dialog.label.originalLocation")
                }
                value={target}
              />
              {foldersToCreate.length > 0 && (
                <Typography variant="caption">
                  {t("archive:dialog.message.restore.recreate", {
                    count: foldersToCreate.length,
                    path: foldersToCreate.join(", "),
                  })}
                </Typography>
              )}
              {isFolder && (
                <Typography variant="caption">
                  {t("archive:dialog.message.restore.folder")}
                </Typography>
              )}
              <Typography variant="caption">
                {t("archive:dialog.message.restore.details")}
              </Typography>
            </>
          ) : (
            <>
              <Typography weight="bold">
                {t("archive:dialog.message.restore.parentMissing")}
              </Typography>
              <Typography variant="caption">
                {t("archive:dialog.message.restore.parentMissingInfo")}
              </Typography>
            </>
          )}
        </section>
        {phase === "running" && (
          <div className={styles.waiting}>
            <Loader size="small" />
            <Typography>{t("archive:dialog.restoring")}</Typography>
          </div>
        )}
      </>
    );
  };

  return (
    // Large: three buttons in the footer
    <Modal isOpen size="large" onOpenChange={(open: boolean) => !open && close()}>
      <div className={styles.dialog}>
        <ModalHeader title={t("archive:dialog.title.restore")} />
        <ModalBody>
          <div className={styles.body}>{renderBody()}</div>
        </ModalBody>
        <ModalFooter>
          <Button
            label={t("archive:button.cancel")}
            isDisabled={phase === "running"}
            onClick={close}
          />
          {phase !== "loading" && (
            <Button
              variant="outlined"
              label={
                target
                  ? t("archive:button.chooseDifferentLocation")
                  : t("archive:button.selectLocation")
              }
              isDisabled={!canPick || phase === "running"}
              onClick={pickLocation}
            />
          )}
          {phase !== "loading" && (
            <Button
              color="accent"
              label={t("archive:button.restore")}
              isDisabled={!target || phase === "running"}
              onClick={restore}
            />
          )}
        </ModalFooter>
      </div>
    </Modal>
  );
};

export default RestoreDialog;
