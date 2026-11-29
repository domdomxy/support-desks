import { Routes } from '@angular/router';
import { ForgotPassword } from './auth/forgot-password/forgot-password';
import { Login } from './auth/login/login';
import { Register } from './auth/register/register';
import { ResetPassword } from './auth/reset-password/reset-password';
import { Account } from './account/account';
import { adminGuard, authGuard, guestGuard } from './core/auth.guards';
import { CategoryManager } from './categories/category-manager/category-manager';
import { TicketDetail } from './tickets/ticket-detail/ticket-detail';
import { TicketList } from './tickets/ticket-list/ticket-list';

export const routes: Routes = [
  { path: '', component: TicketList, canActivate: [authGuard], title: 'Tickets' },
  { path: 'account', component: Account, canActivate: [authGuard], title: 'Account' },
  { path: 'categories', component: CategoryManager, canActivate: [adminGuard], title: 'Categories' },
  {
    path: 'categories/:id/quick-replies',
    loadComponent: () =>
      import('./categories/quick-reply-manager/quick-reply-manager').then((m) => m.QuickReplyManager),
    canActivate: [adminGuard],
    title: 'Quick replies',
  },
  { path: 'tickets/:id', component: TicketDetail, canActivate: [authGuard], title: 'Ticket' },
  { path: 'login', component: Login, canActivate: [guestGuard], title: 'Sign in' },
  { path: 'register', component: Register, canActivate: [guestGuard], title: 'Create account' },
  { path: 'forgot-password', component: ForgotPassword, canActivate: [guestGuard], title: 'Forgot password' },
  { path: 'reset-password', component: ResetPassword, canActivate: [guestGuard], title: 'Reset password' },
  { path: '**', redirectTo: '' },
];
