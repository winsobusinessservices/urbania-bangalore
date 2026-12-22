# Urbania Bangalore – Node API

Express + MySQL backend for the booking / admin platform. Independent of the Java backend.

## Run
1. `cp .env.example .env` and fill DB + JWT_SECRET (+ GOOGLE_MAPS_SERVER_KEY for real routes)
2. `npm install`
3. `npm run migrate` (creates DB + tables) then `npm run seed`
4. `npm run dev`  → http://localhost:8083/api/health
5. `npm test` (fare calculator)

## Endpoints
Public: `GET /api/services|vehicles|destinations|destinations/:slug|tour-packages|tour-packages/:id|local-packages|settings|availability`,
`POST /api/routes/estimate|fares/estimate|places/autocomplete|bookings`, `GET /api/bookings/:reference?token=…`

Admin (Bearer token): `/api/admin/auth/login|me|users`, `/dashboard`, `/vehicles` (+images, pricing, block),
`/destinations`, `/places`, `/packages`, `/services`, `/settings`, `/pricing/rules|local-packages`, `/bookings` (+status, quotations, vehicles).
Roles: staff < manager < super_admin (pricing and content writes need manager+).
