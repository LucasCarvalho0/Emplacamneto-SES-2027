# API (prefixo /api) — todas exigem sessão, exceto POST /auth/login

| Perfil | Rotas |
|---|---|
| Público | `POST /auth/login` |
| Ambos | `GET /auth/me`, `POST /auth/logout` |
| ADMIN | `GET/POST /users`, `PATCH /users/:id`, `POST /users/:id/reset-password`, `GET /users/:id/history` |
| ADMIN | `POST /work-orders/import/preview` (multipart `file`), `GET /work-orders/import/:id/errors.csv`, `POST /work-orders/import/:id/confirm`, `DELETE /work-orders/import/:id`, `GET /work-orders`, `GET /work-orders/:id` |
| ADMIN | `POST /assignments/preview`, `POST /assignments/confirm`, `POST /assignments/reassign` |
| ADMIN | `GET /occurrences`, `POST /occurrences/:id/resolve`, `POST /occurrences/:id/note`, `POST /work-order-vehicles/:id/location` |
| ADMIN | `GET /history`, `GET /reports/operators`, `GET /reports/general`, `GET /reports/export?report=&format=csv|xlsx|pdf`, `GET /dashboard`, `GET /dashboard/tracking`, `GET/PUT /settings/location-rules` |
| OPERATOR | `GET /operator/summary`, `GET /operator/vehicles?q=`, `POST /operator/scan`, `POST /operator/vehicles/:id/complete`, `POST /operator/vehicles/:id/out-of-slot`, `POST /operator/close-service` |

As rotas administrativas exigem perfil ADMIN; as rotas de operacao exigem OPERATOR. O servidor confirma a sessao e o perfil em cada requisicao.
