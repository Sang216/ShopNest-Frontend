import { sessionInterceptor } from './auth';
import { cartFeature, initializeCart, persistCart } from './cart.store';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { ApplicationConfig, provideAppInitializer, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideRouter } from '@angular/router';
import { provideEffects } from '@ngrx/effects';
import { provideState, provideStore } from '@ngrx/store';
import { routes } from './app.routes';
import { catalogFeature, loadDetail, loadList } from './catalog.store';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(), provideRouter(routes), provideHttpClient(withInterceptors([sessionInterceptor])),
    provideStore(), provideState(catalogFeature), provideState(cartFeature),
    provideEffects({ loadList, loadDetail, persistCart }), provideAppInitializer(initializeCart),
  ],
};
