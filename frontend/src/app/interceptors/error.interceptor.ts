import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { MatSnackBar } from '@angular/material/snack-bar';
import { catchError, throwError } from 'rxjs';

/**
 * Global HTTP error interceptor that surfaces API errors via Material snackbar.
 */
export const errorInterceptor: HttpInterceptorFn = (req, next) => {
  const snackBar = inject(MatSnackBar);

  return next(req).pipe(
    catchError((error: HttpErrorResponse) => {
      const message =
        error.error?.message ||
        error.error?.error ||
        error.message ||
        'An unexpected error occurred';

      snackBar.open(message, 'Dismiss', {
        duration: 4500,
        panelClass: ['error-snackbar'],
      });

      return throwError(() => error);
    })
  );
};
