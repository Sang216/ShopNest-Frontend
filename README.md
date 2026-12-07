# ShopNest Frontend

Run `npm ci` and `npm start`, then open http://localhost:4200. Start ShopNest separately to browse live products. Catalog browsing uses public endpoints and can run independently of UserAuthService.

| Frontend prefix | Development target | Example backend path |
| --- | --- | --- |
| `/api/catalog` | `http://127.0.0.1:8080` | `/products` |
| `/api/auth` | `http://127.0.0.1:8081` | `/auth/healthcheck` |

The Angular development proxy strips the prefix before forwarding. To change a target in PowerShell, set `$env:SHOPNEST_CATALOG_URL` or `$env:SHOPNEST_AUTH_URL` to the service origin before starting the dev server. Restart the server after changing either value.

For production, configure the web server to forward these prefixes to the corresponding services with the same prefix removal. Serve `index.html` for frontend routes such as `/products/<uuid>` so direct links and refreshes work.

Run `npm test -- --watch=false` for tests and `npm run build` for a production build.

### Browser sign-in

Open the storefront at `http://localhost:4200` and run UserAuthService at `http://localhost:8081`. Use the same hostname for both browser-facing URLs so the temporary OAuth session cookie reaches the callback and the proxied exchange. Google and GitHub should have their respective UserAuthService callback URLs registered (`/login/oauth2/code/google` and `/login/oauth2/code/github`).

For different ports, configure UserAuthService's `SHOPNEST_AUTH_PUBLIC_ORIGIN` and `SHOPNEST_STOREFRONT_ORIGIN`, the Angular auth proxy target, and the providers' registered callbacks. In a hosted environment, expose both browser flows on one HTTPS hostname through a reverse proxy. Registration and sign-in are public. Catalog, product details, and cart require an in-memory session, so refreshing opens sign-in again.
