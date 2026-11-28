import { Component, inject } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { AccountMenu } from './account/account-menu/account-menu';
import { AuthService } from './core/auth.service';
import { ChatDockService } from './core/chat-dock.service';
import { NotificationBell } from './notifications/notification-bell/notification-bell';
import { ChatDock } from './tickets/chat-dock/chat-dock';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, ChatDock, NotificationBell, AccountMenu],
  templateUrl: './app.html',
  styleUrl: './app.css',
})
export class App {
  protected readonly auth = inject(AuthService);
  protected readonly chat = inject(ChatDockService);
}
