import { CurrencyPipe } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSnackBar } from '@angular/material/snack-bar';
import { Product } from '../../models/order.model';
import { ApiService } from '../../services/api.service';
import { CartService } from '../../services/cart.service';

@Component({
  selector: 'app-products',
  standalone: true,
  imports: [
    CurrencyPipe,
    MatCardModule,
    MatButtonModule,
    MatIconModule,
    MatProgressSpinnerModule,
  ],
  template: `
    <div class="page-container">
      <h2>Products</h2>

      @if (loading()) {
        <div class="center">
          <mat-spinner diameter="40"></mat-spinner>
        </div>
      } @else {
        <div class="product-grid">
          @for (product of products(); track product.id) {
            <mat-card>
              <mat-card-header>
                <mat-card-title>{{ product.name }}</mat-card-title>
                <mat-card-subtitle>{{ product.price | currency }}</mat-card-subtitle>
              </mat-card-header>
              <mat-card-content>
                <p>{{ product.description }}</p>
                <p class="stock">In stock: {{ product.stock }}</p>
              </mat-card-content>
              <mat-card-actions align="end">
                <button
                  mat-flat-button
                  color="primary"
                  [disabled]="product.stock === 0"
                  (click)="addToCart(product)"
                >
                  <mat-icon>add_shopping_cart</mat-icon>
                  Add to Cart
                </button>
              </mat-card-actions>
            </mat-card>
          }
        </div>
      }
    </div>
  `,
  styles: [`
    .product-grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(280px, 1fr));
      gap: 16px;
    }
    .stock {
      font-size: 0.85rem;
      color: #555;
    }
    .center {
      display: flex;
      justify-content: center;
      padding: 40px;
    }
  `],
})
export class ProductsComponent implements OnInit {
  private readonly api = inject(ApiService);
  private readonly cart = inject(CartService);
  private readonly snackBar = inject(MatSnackBar);

  readonly products = signal<Product[]>([]);
  readonly loading = signal(true);

  ngOnInit(): void {
    this.api.getProducts().subscribe({
      next: (data) => {
        this.products.set(data);
        this.loading.set(false);
      },
      error: () => this.loading.set(false),
    });
  }

  addToCart(product: Product): void {
    this.cart.addItem(product, 1);
    this.snackBar.open(`Added ${product.name} to cart`, 'OK', { duration: 2000 });
  }
}
