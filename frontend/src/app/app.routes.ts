import { Routes } from '@angular/router';
import { TicketDetail } from './tickets/ticket-detail/ticket-detail';
import { TicketForm } from './tickets/ticket-form/ticket-form';
import { TicketList } from './tickets/ticket-list/ticket-list';

export const routes: Routes = [
  { path: '', component: TicketList, title: 'Tickets' },
  { path: 'new', component: TicketForm, title: 'New ticket' },
  { path: 'tickets/:id', component: TicketDetail, title: 'Ticket' },
  { path: '**', redirectTo: '' },
];
