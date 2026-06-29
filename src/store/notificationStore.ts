import { create } from "zustand";
import { Notification } from "../types";
import { getNotifications, markNotificationAsRead, markAllNotificationsAsRead } from "../api";
import toast from "react-hot-toast";

interface NotificationState {
  notifications: Notification[];
  loading: boolean;
  unreadCount: number;
  fetchNotifications: () => Promise<void>;
  markAsRead: (id: string) => Promise<void>;
  markAllAsRead: () => Promise<void>;
  addInAppNotification: (notif: Notification) => void;
}

export const useNotificationStore = create<NotificationState>((set, get) => ({
  notifications: [],
  loading: false,
  unreadCount: 0,
  fetchNotifications: async () => {
    try {
      const data = await getNotifications();
      // Sort with newest first
      const sorted = [...data].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
      const unreadCount = sorted.filter((n) => !n.read).length;
      set({ notifications: sorted, unreadCount });
    } catch (err) {
      console.warn("Failed to fetch notifications:", err);
    } finally {
      set({ loading: false });
    }
  },
  markAsRead: async (id) => {
    try {
      await markNotificationAsRead(id);
      const updated = get().notifications.map((n) =>
        n.id === id ? { ...n, read: true } : n
      );
      const unreadCount = updated.filter((n) => !n.read).length;
      set({ notifications: updated, unreadCount });
    } catch (err) {
      console.warn("Failed to mark notification as read:", err);
    }
  },
  markAllAsRead: async () => {
    try {
      await markAllNotificationsAsRead();
      const updated = get().notifications.map((n) => ({ ...n, read: true }));
      set({ notifications: updated, unreadCount: 0 });
      toast.success("All notifications marked as read");
    } catch (err) {
      console.warn("Failed to mark all as read:", err);
    }
  },
  addInAppNotification: (notif) => {
    const exists = get().notifications.some((n) => n.id === notif.id);
    if (exists) return;
    const updated = [notif, ...get().notifications];
    const unreadCount = updated.filter((n) => !n.read).length;
    set({ notifications: updated, unreadCount });
  }
}));
