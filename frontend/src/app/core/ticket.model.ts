export type Status = 'NEW' | 'IN_PROGRESS' | 'RESOLVED' | 'CLOSED';
export type Priority = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';

export const STATUSES: Status[] = ['NEW', 'IN_PROGRESS', 'RESOLVED', 'CLOSED'];
export const PRIORITIES: Priority[] = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'];

export interface Ticket {
  id: number;
  title: string;
  description: string;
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

export interface TicketDetails {
  ticket: Ticket;
  history: TicketHistory[];
  allowedTransitions: Status[];
}

/** Note: no priority or status. The Java side decides both. */
export interface CreateTicketRequest {
  title: string;
  description: string;
  requesterName: string;
  requesterEmail: string;
}

export function statusLabel(status: Status): string {
  return status.replace('_', ' ').toLowerCase();
}
