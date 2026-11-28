import { Role } from './auth.model';

export type Status = 'NEW' | 'IN_PROGRESS' | 'RESOLVED' | 'CLOSED';
export type Priority = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';

export type Category = 'TECHNICAL' | 'ACCOUNT' | 'BILLING' | 'FEATURE_REQUEST' | 'OTHER';

export const STATUSES: Status[] = ['NEW', 'IN_PROGRESS', 'RESOLVED', 'CLOSED'];
export const PRIORITIES: Priority[] = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'];
export const CATEGORIES: Category[] = ['TECHNICAL', 'ACCOUNT', 'BILLING', 'FEATURE_REQUEST', 'OTHER'];

export interface Ticket {
  id: number;
  ownerId: number;
  title: string;
  description: string;
  category: Category;
  requesterName: string;
  requesterEmail: string;
  priority: Priority;
  status: Status;
  createdAt: string;
  updatedAt: string;
}

export interface TicketHistory {
  id: number;
  ticketId: number;
  action: string;
  details: string;
  createdAt: string;
}

export interface TicketMessage {
  id: number;
  ticketId: number;
  authorId: number;
  authorName: string;
  authorRole: Role;
  body: string;
  createdAt: string;
}

export interface TicketDetails {
  ticket: Ticket;
  history: TicketHistory[];
  allowedTransitions: Status[];
}

/** Note: no owner, priority or status. The token identifies the owner, Java decides the rest. */
export interface CreateTicketRequest {
  title: string;
  description: string;
  category: Category;
}

export function statusLabel(status: Status): string {
  return status.replace('_', ' ').toLowerCase();
}

const CATEGORY_LABELS: Record<Category, string> = {
  TECHNICAL: 'Technical',
  ACCOUNT: 'Account',
  BILLING: 'Billing',
  FEATURE_REQUEST: 'Feature request',
  OTHER: 'Other',
};

export function categoryLabel(category: Category): string {
  return CATEGORY_LABELS[category];
}
