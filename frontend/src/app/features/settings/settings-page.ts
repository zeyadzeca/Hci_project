import { ChangeDetectorRef, Component, inject } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ApiService } from '../../core/api.service';
import { AuthService } from '../../core/auth.service';
import { finalize, switchMap } from 'rxjs';

@Component({
  selector: 'app-settings-page',
  standalone: true,
  imports: [ReactiveFormsModule],
  templateUrl: './settings-page.html',
})
export class SettingsPage {
  private api = inject(ApiService);
  private auth = inject(AuthService);
  private fb = inject(FormBuilder);
  private cdr = inject(ChangeDetectorRef);
  error = '';
  toast = '';
  loading = true;
  busy = false;
  showPassword = false;
  profile = this.fb.nonNullable.group({
    name: ['', Validators.required],
    email: ['', [Validators.required, Validators.email]],
    notificationsEnabled: [true],
  });
  password = this.fb.nonNullable.group({
    currentPassword: ['', Validators.required],
    newPassword: ['', [Validators.required, Validators.minLength(8)]],
  });

  constructor() {
    this.load();
  }

  load() {
    this.loading = true;
    this.error = '';
    this.api.profile().subscribe({
      next: (p) => {
        this.profile.patchValue({
          name: p.name,
          email: p.email,
          notificationsEnabled: !!p.notificationsEnabled,
        });
        this.loading = false;
        this.cdr.markForCheck();
      },
      error: (e) => {
        this.error = e.error?.message || 'Could not load settings.';
        this.loading = false;
        this.cdr.markForCheck();
      },
    });
  }

  saveProfile() {
    if (this.profile.invalid || this.busy) {
      this.profile.markAllAsTouched();
      this.cdr.markForCheck();
      return;
    }

    this.busy = true;
    this.error = '';
    this.toast = '';
    const v = this.profile.getRawValue();

    this.api.updateProfile({ fullName: v.name, email: v.email }).pipe(
      switchMap(() => this.api.updatePreferences({
        currency: 'EGP',
        language: 'en',
        theme: 'light',
        notificationsEnabled: v.notificationsEnabled,
      })),
      finalize(() => {
        this.busy = false;
        this.cdr.markForCheck();
      }),
    ).subscribe({
      next: () => {
        this.toast = 'Profile updated';
        this.auth.me().subscribe();
        this.cdr.markForCheck();
      },
      error: (e) => {
        this.error = e.error?.message || 'Could not update profile settings.';
        this.cdr.markForCheck();
      },
    });
  }

  savePassword() {
    if (this.password.invalid) {
      this.password.markAllAsTouched();
      return;
    }
    this.api.updatePassword(this.password.getRawValue()).subscribe({
      next: () => {
        this.toast = 'Password updated';
        this.password.reset();
      },
      error: (e) => (this.error = e.error?.message || 'Could not update password.'),
    });
  }
}
