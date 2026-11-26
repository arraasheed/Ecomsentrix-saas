import { Injectable, signal } from '@angular/core';

export interface ToastMessage {
  id: string;
  title: string;
  description?: string;
  tone: 'default' | 'success' | 'warning' | 'danger';
}

@Injectable({
  providedIn: 'root',
})
export class ToastService {
  readonly messages = signal<ToastMessage[]>([]);

  show(title: string, description?: string, tone: ToastMessage['tone'] = 'default'): void {
    const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    this.messages.update((list) => [...list.slice(-3), { id, title, description, tone }]);
    setTimeout(() => this.dismiss(id), 4200);
  }

  dismiss(id: string): void {
    this.messages.update((list) => list.filter((item) => item.id !== id));
  }
}
