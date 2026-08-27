import { Routes } from '@angular/router';
import { authGuard } from './core/auth.guard';

export const routes: Routes = [
  { path: 'login', loadComponent: () => import('./pages/login/login.component').then(m => m.LoginComponent) },
  {
    path: 'stores',
    canActivate: [authGuard],
    loadComponent: () => import('./pages/store-list/store-list.component').then(m => m.StoreListComponent),
  },
  {
    path: 'favorites',
    canActivate: [authGuard],
    loadComponent: () => import('./pages/favorites/favorites.component').then(m => m.FavoritesComponent),
  },
  {
    path: 'roulette',
    canActivate: [authGuard],
    loadComponent: () => import('./pages/roulette/roulette.component').then(m => m.RouletteComponent),
  },
  {
    path: 'stores/:id',
    canActivate: [authGuard],
    loadComponent: () => import('./pages/store-detail/store-detail.component').then(m => m.StoreDetailComponent),
  },
  { path: '', pathMatch: 'full', redirectTo: 'stores' },
  { path: '**', redirectTo: 'stores' },
];
