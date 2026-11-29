import { Component, inject } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { AccountMenu } from './account/account-menu/account-menu';
import { AuthService } from './core/auth.service';
import { ChatDockService } from './core/chat-dock.service';
import { ExternalLinkGuard } from './shared/external-link-guard/external-link-guard';
import { NotificationBell } from './notifications/notification-bell/notification-bell';
import { ChatDock } from './tickets/chat-dock/chat-dock';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, ChatDock, NotificationBell, AccountMenu, ExternalLinkGuard],
  templateUrl: './app.html',
  styleUrl: './app.css',
})
export class App {
  protected readonly auth = inject(AuthService);
  protected readonly chat = inject(ChatDockService);
}
