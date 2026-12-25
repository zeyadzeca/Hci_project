import { ChangeDetectorRef, Component, inject } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { AuthService } from '../../core/auth.service';
import { timeout } from 'rxjs';

@Component({
  selector: 'app-auth-page',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink],
  templateUrl: './auth-page.html',
})
export class AuthPage {
  private fb = inject(FormBuilder);
  private auth = inject(AuthService);
  private cdr = inject(ChangeDetectorRef);
  private router = inject(Router);
  private route = inject(ActivatedRoute);
  mode: 'login' | 'register' | 'forgot' = 'login';
  loading = false;
  error = '';
  info = '';
  showPassword = false;
  showConfirm = false;

  constructor() {
    this.route.data.subscribe((d) => (this.mode = d['mode']));
  }

  form = this.fb.nonNullable.group({
    fullName: [''],
    email: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required, Validators.minLength(8), Validators.maxLength(128)]],
    confirmPassword: [''],
  });

  get passwordsMismatch() {
    const v = this.form.getRawValue();
    return this.mode === 'register' && !!v.confirmPassword && v.password !== v.confirmPassword;
  }

  submit() {
    this.error = '';
    this.info = '';
    this.cdr.markForCheck();
    const v = this.form.getRawValue();
    if (this.mode === 'forgot') {
      if (this.form.controls.email.invalid) {
        this.form.controls.email.markAsTouched();
        return;
      }
      this.loading = true;
      this.auth.forgot(v.email).pipe(timeout(20000)).subscribe({
        next: (r) => {
          this.info = r.message;
          this.loading = false;
          this.cdr.markForCheck();
        },
        error: (e) => {
          this.error = this.requestError(e, 'Unable to process the request.');
          this.loading = false;
          this.cdr.markForCheck();
        },
      });
      return;
    }
    if (this.mode === 'register') {
      if (!v.fullName.trim() || v.password !== v.confirmPassword) {
        this.error = v.password !== v.confirmPassword ? 'Passwords do not match.' : 'Enter your full name.';
        return;
      }
      if (this.form.invalid) {
        this.form.markAllAsTouched();
        return;
      }
      this.loading = true;
      this.auth.register({ fullName: v.fullName, email: v.email, password: v.password }).pipe(timeout(20000)).subscribe({
        next: () => {
          this.loading = false;
          this.cdr.markForCheck();
          void this.router.navigateByUrl('/dashboard');
        },
        error: (e) => {
          this.error = this.requestError(e, 'Unable to create the account.');
          this.loading = false;
          this.cdr.markForCheck();
        },
      });
      return;
    }
    if (this.form.controls.email.invalid || this.form.controls.password.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    this.loading = true;
    this.auth.login({ email: v.email, password: v.password }).pipe(timeout(20000)).subscribe({
      next: () => {
        this.loading = false;
        this.cdr.markForCheck();
        void this.router.navigateByUrl('/dashboard');
      },
      error: (e) => {
        this.error = this.requestError(e, 'Unable to sign in. Check the API and database connection.');
        this.loading = false;
        this.cdr.markForCheck();
      },
    });
  }

  private requestError(error: any, fallback: string): string {
    if (error?.name === 'TimeoutError') return 'The server is taking too long to respond. Check that the backend and database are running, then try again.';
    if (error?.status === 0) return 'Cannot reach the server. Make sure the backend is running.';
    return error?.error?.message || fallback;
  }

}
