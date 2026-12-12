import { Routes } from '@angular/router';

export const routes: Routes = [
  { path: '', redirectTo: 'products', pathMatch: 'full' },
  {
    path: 'products',
    loadComponent: () =>
      import('./pages/products/products.component').then((m) => m.ProductsComponent),
  },
  {
    path: 'cart',
    loadComponent: () =>
      import('./pages/cart/cart.component').then((m) => m.CartComponent),
  },
  {
    path: 'place-order',
    loadComponent: () =>
      import('./pages/place-order/place-order.component').then((m) => m.PlaceOrderComponent),
  },
  {
    path: 'orders',
    loadComponent: () =>
      import('./pages/orders/orders.component').then((m) => m.OrdersComponent),
  },
  { path: 'ops-assistant', loadComponent: () => import('./pages/ops-assistant/ops-assistant.component').then((m) => m.OpsAssistantComponent) },
  { path: '**', redirectTo: 'products' },
];

