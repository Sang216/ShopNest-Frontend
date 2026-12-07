import { ProfileMenu } from './profile-menu';
import { AuthSession } from './auth';
import { Store } from '@ngrx/store';
import { selectCount } from './cart.store';
import { Component, inject } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';

@Component({
  selector: 'app-root',
  imports: [ProfileMenu, RouterLink, RouterLinkActive, RouterOutlet],
  templateUrl: './app.html',
})
export class App {
  protected readonly session = inject(AuthSession);
  protected readonly count = inject(Store).selectSignal(selectCount);
}
