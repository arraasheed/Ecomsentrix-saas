import {ChangeDetectionStrategy, Component} from '@angular/core';
import {RouterOutlet} from '@angular/router';
import {OfflineBanner} from './shared/pwa/offline-banner';
import {ToastContainer} from './shared/ui/toast-container';

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-root',
  imports: [RouterOutlet, ToastContainer, OfflineBanner],
  templateUrl: './app.html',
  styleUrl: './app.css',
})
export class App {}
