export type NotificationType = 'TICKET_CREATED' | 'NEW_MESSAGE' | 'STATUS_CHANGED';

/** Named AppNotification because the browser already has a global Notification. */
export interface AppNotification {
  id: number;
  ticketId: number;
  type: NotificationType;
  message: string;
  seen: boolean;
  createdAt: string;
}

export interface Notifications {
  /** All unseen ones, even if the list below only holds the latest. */
  unreadCount: number;
  items: AppNotification[];
}
