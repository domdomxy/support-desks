import { Routes } from '@angular/router';
import { Login } from './auth/login/login';
import { Register } from './auth/register/register';
import { Account } from './account/account';
import { adminGuard, authGuard, guestGuard, userGuard } from './core/auth.guards';
import { CategoryManager } from './categories/category-manager/category-manager';
import { TicketDetail } from './tickets/ticket-detail/ticket-detail';
import { TicketForm } from './tickets/ticket-form/ticket-form';
import { TicketList } from './tickets/ticket-list/ticket-list';

export const routes: Routes = [
  { path: '', component: TicketList, canActivate: [authGuard], title: 'Tickets' },
  { path: 'new', component: TicketForm, canActivate: [userGuard], title: 'New ticket' },
  { path: 'account', component: Account, canActivate: [userGuard], title: 'Account' },
  { path: 'categories', component: CategoryManager, canActivate: [adminGuard], title: 'Categories' },
  { path: 'tickets/:id', component: TicketDetail, canActivate: [authGuard], title: 'Ticket' },
  { path: 'login', component: Login, canActivate: [guestGuard], title: 'Sign in' },
  { path: 'register', component: Register, canActivate: [guestGuard], title: 'Create account' },
  { path: '**', redirectTo: '' },
];
