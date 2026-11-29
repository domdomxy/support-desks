import { Role } from './auth.model';

export type Status = 'NEW' | 'IN_PROGRESS' | 'RESOLVED' | 'CLOSED';
export type Priority = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';

export const STATUSES: Status[] = ['NEW', 'IN_PROGRESS', 'RESOLVED', 'CLOSED'];
export const PRIORITIES: Priority[] = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'];

/** Created and renamed by admins. */
export interface Category {
  id: number;
  name: string;
}

export interface Ticket {
  id: number;
  ownerId: number;
  title: string;
  description: string;
  /** Null when an admin deleted the category the ticket was in. */
  category: Category | null;
  requesterName: string;
  requesterEmail: string;
  priority: Priority;
  status: Status;
  /** The owner moved it to their archive. */
  archivedByOwner: boolean;
  /** An admin moved it to the admins' archive (only matters to admins). */
  archivedByAdmin: boolean;
  /** The owner deleted it from their side (only admins still see it). */
  deletedByOwner: boolean;
  createdAt: string;
  updatedAt: string;
  lastActivityAt?: string;
  escalatedAt?: string | null;
  awaitingAdminReply?: boolean;
}

/** One page of the ticket list. `page` starts at 0. */
export interface TicketPage {
  items: Ticket[];
  page: number;
  size: number;
  totalItems: number;
  totalPages: number;
}

export interface TicketHistory {
  id: number;
  ticketId: number;
  action: string;
  details: string;
  createdAt: string;
}

export interface TicketAttachment {
  id: number;
  ticketId: number;
  messageId: number;
  originalFilename: string;
  contentType: string;
  sizeBytes: number;
  createdAt: string;
}

export interface TicketMessage {
  id: number;
  ticketId: number;
  authorId: number;
  authorName: string;
  authorRole: Role;
  body: string;
  /** Written by the system (when the ticket was created or closed), not by a person. */
  automated: boolean;
  createdAt: string;
  attachments?: TicketAttachment[];
}

export interface TicketDetails {
  ticket: Ticket;
  history: TicketHistory[];
  allowedTransitions: Status[];
  /** The files sent with the ticket itself, when it was created. */
  attachments?: TicketAttachment[];
}

/** Note: no owner, priority or status. The token identifies the owner, Java decides the rest. */
export interface CreateTicketRequest {
  title: string;
  description: string;
  categoryId: number;
}

export function statusLabel(status: Status): string {
  return status.replace('_', ' ').toLowerCase();
}

/** Never blank: a ticket without a category still shows something. */
export function categoryLabel(category: Category | null | undefined): string {
  return category?.name || 'Uncategorized';
}
