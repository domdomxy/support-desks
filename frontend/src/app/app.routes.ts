import { Routes } from '@angular/router';
import { Login } from './auth/login/login';
import { Register } from './auth/register/register';
import { authGuard, guestGuard, userGuard } from './core/auth.guards';
import { TicketDetail } from './tickets/ticket-detail/ticket-detail';
import { TicketForm } from './tickets/ticket-form/ticket-form';
import { TicketList } from './tickets/ticket-list/ticket-list';

export const routes: Routes = [
  { path: '', component: TicketList, canActivate: [authGuard], title: 'Tickets' },
  { path: 'new', component: TicketForm, canActivate: [userGuard], title: 'New ticket' },
  { path: 'tickets/:id', component: TicketDetail, canActivate: [authGuard], title: 'Ticket' },
  { path: 'login', component: Login, canActivate: [guestGuard], title: 'Sign in' },
  { path: 'register', component: Register, canActivate: [guestGuard], title: 'Create account' },
  { path: '**', redirectTo: '' },
];
