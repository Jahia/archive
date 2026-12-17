import { useNotifications } from "@jahia/react-material";

export type Notify = (message: string, variant?: string) => void;

// jContent 3.8 has no window.jahia.toastDispatcher: it notifies through the shared @jahia/react-material
export const useNotify = (): Notify => {
  const notifications = useNotifications();
  return (message, variant = "info") => {
    if (notifications?.notify) {
      notifications.notify(message, ["closeButton"]);
      return;
    }

    globalThis.jahia?.toastDispatcher?.add?.({ message, variant });
  };
};
