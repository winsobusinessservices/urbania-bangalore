// OpenAPI 3 spec for the Urbania API. Compact helpers keep this readable; request examples are what you see in "Try it out".
const J = 'application/json';
const body = (example, schema = { type: 'object' }) => ({ required: true, content: { [J]: { schema, example } } });
const form = (field, multiple = true) => ({
  required: true,
  content: { 'multipart/form-data': { schema: { type: 'object', properties: { [field]: multiple ? { type: 'array', items: { type: 'string', format: 'binary' } } : { type: 'string', format: 'binary' } } } } },
});
const idParam = (name = 'id') => ({ name, in: 'path', required: true, schema: { type: 'integer' } });
const q = (name, extra = {}) => ({ name, in: 'query', schema: { type: 'string' }, ...extra });
const resp = { 200: { description: 'OK', content: { [J]: { schema: { $ref: '#/components/schemas/Success' } } } }, 400: { $ref: '#/components/responses/Validation' } };
const adminResp = { ...resp, 401: { $ref: '#/components/responses/Unauthorized' }, 403: { $ref: '#/components/responses/Forbidden' } };

const op = (tag, summary, { admin = false, params, requestBody, description, created } = {}) => ({
  tags: [tag], summary, ...(description && { description }),
  ...(admin && { security: [{ bearerAuth: [] }] }),
  ...(params && { parameters: params }), ...(requestBody && { requestBody }),
  responses: created ? { ...(admin ? adminResp : resp), 201: resp[200] } : admin ? adminResp : resp,
});

const stops = [
  { name: 'Bangalore', lat: 12.9716, lng: 77.5946, kind: 'pickup' },
  { name: 'Coorg', lat: 12.4244, lng: 75.7382, kind: 'drop' },
];
const trip = { service_code: 'outstation', trip_type: 'round_trip', vehicle_ids: [3], passengers: 6, start_date: '2027-01-15', return_date: '2027-01-17', stops };
const customer = { customer_name: 'Ananya Shah', customer_mobile: '9740371016', customer_email: 'ananya@example.com', luggage: '4 bags', special_requirements: 'Child seat', service_details: { sightseeing: ['Abbey Falls', "Raja's Seat"], overnight_required: true } };
const vehicle = { name: 'Tempo Traveller 9 Seater', type: 'Luxury', badge: 'Most Popular', phone: '+91 97403 71016', seats: 9, has_ac: true, has_recliner: false, has_charging: true, luggage_capacity: '4 large bags', features: ['Captain seats', 'USB charging'], service_tags: ['Airport Transfer'], description: 'Spacious', is_active: true };
const dest = { name: 'Coorg', state: 'Karnataka', country: 'India', short_description: 'Coffee hills', description: 'Long text', cover_image: '/uploads/x.jpg', distance_km: 265, travel_time: '6 hr 30 min', recommended_duration: '2-3 days', best_season: 'Oct–Mar', seo_title: 'Coorg tour', seo_description: '…', status: 'published' };
const place = { destination_id: 1, name: 'Abbey Falls', description: 'Waterfall', maps_url: 'https://maps.google.com/?q=Abbey+Falls', address: 'Madikeri', opening_time: '09:00', closing_time: '17:30', visit_duration_minutes: 60, entry_fee_info: '₹20', display_order: 0, is_active: true };
const pkg = { destination_id: 1, name: 'Coorg 2 Days / 1 Night', description: 'Weekend', duration_days: 2, duration_nights: 1, starting_location: 'Bangalore', final_drop_location: 'Bangalore', estimated_km: 520, inclusions: ['Vehicle', 'Driver'], exclusions: ['Entry tickets'], status: 'published',
  vehicles: [{ vehicle_id: 3, price: 14000 }], days: [{ day_number: 1, title: 'Bangalore → Coorg', overnight_location: 'Madikeri', stops: [{ place_id: 1 }, { label: 'Lunch stop' }] }, { day_number: 2, title: 'Return', stops: [{ place_id: 2 }] }] };

const paths = {
  // ---------- Public ----------
  '/api/health': { get: op('Public', 'Health check') },
  '/api/services': { get: op('Public', 'Active services') },
  '/api/vehicles': { get: op('Public', 'Active vehicles', { params: [q('passengers', { schema: { type: 'integer' }, description: 'Only vehicles with at least this many seats' })] }) },
  '/api/places': { get: op('Public', 'Published destinations in the homepage-card shape') },
  '/api/faqs': { get: op('Public', 'Active FAQs') },
  '/api/reviews': { get: op('Public', 'Active customer reviews') },
  '/api/destinations': { get: op('Public', 'Published destinations') },
  '/api/destinations/{slug}': { get: op('Public', 'Destination page data (gallery, places, packages)', { params: [{ name: 'slug', in: 'path', required: true, schema: { type: 'string' }, example: 'coorg' }] }) },
  '/api/tour-packages': { get: op('Public', 'Published tour packages', { params: [q('destination', { description: 'Destination slug' })] }) },
  '/api/tour-packages/{id}': { get: op('Public', 'Package details with day-wise itinerary (id or slug)', { params: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }] }) },
  '/api/local-packages': { get: op('Public', 'Local rental packages with per-vehicle prices') },
  '/api/settings': { get: op('Public', 'Public website settings') },
  '/api/availability': { get: op('Public', 'Vehicle availability for dates', { params: [q('start_date', { required: true, schema: { type: 'string', format: 'date' } }), q('end_date', { schema: { type: 'string', format: 'date' } }), q('passengers', { schema: { type: 'integer' } })] }) },
  '/api/routes/estimate': { post: op('Estimates', 'Distance and time for ordered stops', { requestBody: body({ stops }) }) },
  '/api/fares/estimate': { post: op('Estimates', 'Server-calculated fare estimate', { description: 'service_code: airport, corporate, wedding, outstation, local (needs local_package_id), custom_tour, package (needs package_id).', requestBody: body(trip) }) },
  '/api/places/autocomplete': { post: op('Estimates', 'Google Places autocomplete (key stays server-side)', { requestBody: body({ input: 'Kempegowda Airport', sessionToken: 'abc123' }) }) },
  '/api/bookings': { post: op('Bookings', 'Submit a booking request', { description: 'Fare is recalculated on the server; any client-sent amount is ignored. `website` is a spam honeypot — leave it empty.', requestBody: body({ ...trip, ...customer }), created: true }) },
  '/api/bookings/{reference}': { get: op('Bookings', 'View own booking (needs the private token returned at creation)', { params: [{ name: 'reference', in: 'path', required: true, schema: { type: 'string' }, example: 'UB-2027-00001' }, q('token', { required: true })] }) },

  // ---------- Admin: auth ----------
  '/api/admin/auth/login': { post: op('Admin · Auth', 'Log in, returns a JWT (use the Authorize button)', { requestBody: body({ email: 'admin@urbaniabangalore.com', password: 'ChangeMe@123' }) }) },
  '/api/admin/auth/me': { get: op('Admin · Auth', 'Current admin', { admin: true }) },
  '/api/admin/auth/change-password': { post: op('Admin · Auth', 'Change own password', { admin: true, requestBody: body({ currentPassword: 'old', newPassword: 'NewPass123' }) }) },
  '/api/admin/auth/users': {
    get: op('Admin · Auth', 'List staff (super_admin)', { admin: true }),
    post: op('Admin · Auth', 'Create staff (super_admin)', { admin: true, created: true, requestBody: body({ name: 'Staff One', email: 'staff@urbaniabangalore.com', password: 'Passw0rd123', role: 'staff' }) }),
  },
  '/api/admin/auth/users/{id}': { patch: op('Admin · Auth', 'Change role / deactivate (super_admin)', { admin: true, params: [idParam()], requestBody: body({ role: 'manager', is_active: true }) }) },
  '/api/admin/dashboard': { get: op('Admin · Dashboard', 'Counts, revenue and monthly summary', { admin: true }) },

  // ---------- Admin: fleet ----------
  '/api/admin/vehicles': {
    get: op('Admin · Fleet', 'All vehicles (incl. inactive) with images', { admin: true }),
    post: op('Admin · Fleet', 'Add vehicle (manager+)', { admin: true, created: true, requestBody: body(vehicle) }),
  },
  '/api/admin/vehicles/{id}': {
    get: op('Admin · Fleet', 'Vehicle with images, pricing, blocks and assigned bookings', { admin: true, params: [idParam()] }),
    put: op('Admin · Fleet', 'Edit vehicle (manager+)', { admin: true, params: [idParam()], requestBody: body(vehicle) }),
    delete: op('Admin · Fleet', 'Delete vehicle (super_admin; refused if it has bookings)', { admin: true, params: [idParam()] }),
  },
  '/api/admin/vehicles/{id}/images': { post: op('Admin · Fleet', 'Upload multiple images (JPG/PNG/WEBP, 5MB each)', { admin: true, created: true, params: [idParam()], requestBody: form('images') }) },
  '/api/admin/vehicles/{id}/images/{imageId}': { delete: op('Admin · Fleet', 'Remove image', { admin: true, params: [idParam(), idParam('imageId')] }) },
  '/api/admin/vehicles/{id}/pricing': { put: op('Admin · Fleet', 'Set vehicle rates (service_code null = default for all services)', { admin: true, params: [idParam()], requestBody: body({ service_code: null, per_km_rate: 24, min_km_per_day: 250, driver_allowance_per_day: 500, night_allowance: 300, extra_km_rate: 24, waiting_charge_per_hour: 150, extra_hour_rate: 150, base_fare: 0 }) }) },
  '/api/admin/vehicles/{id}/pricing/{pricingId}': { delete: op('Admin · Fleet', 'Remove a service-specific rate (falls back to the default rate)', { admin: true, params: [idParam(), idParam('pricingId')] }) },
  '/api/admin/vehicles/{id}/block': { post: op('Admin · Fleet', 'Block vehicle dates (maintenance etc.)', { admin: true, created: true, params: [idParam()], requestBody: body({ start_date: '2027-02-01', end_date: '2027-02-03', reason: 'maintenance', note: 'Service' }) }) },
  '/api/admin/vehicles/{id}/block/{blockId}': { delete: op('Admin · Fleet', 'Remove a block', { admin: true, params: [idParam(), idParam('blockId')] }) },

  // ---------- Admin: destinations / places / packages ----------
  '/api/admin/destinations': {
    get: op('Admin · Destinations', 'All destinations (incl. drafts)', { admin: true }),
    post: op('Admin · Destinations', 'Add destination (slug auto-generated)', { admin: true, created: true, requestBody: body(dest) }),
  },
  '/api/admin/destinations/{id}': {
    get: op('Admin · Destinations', 'Destination with gallery', { admin: true, params: [idParam()] }),
    put: op('Admin · Destinations', 'Edit destination', { admin: true, params: [idParam()], requestBody: body(dest) }),
    delete: op('Admin · Destinations', 'Delete destination (super_admin)', { admin: true, params: [idParam()] }),
  },
  '/api/admin/destinations/{id}/cover': { post: op('Admin · Destinations', 'Upload cover image', { admin: true, params: [idParam()], requestBody: form('image', false) }) },
  '/api/admin/destinations/{id}/gallery': { post: op('Admin · Destinations', 'Upload gallery images', { admin: true, created: true, params: [idParam()], requestBody: form('images') }) },
  '/api/admin/destinations/{id}/gallery/{imageId}': { delete: op('Admin · Destinations', 'Remove gallery image', { admin: true, params: [idParam(), idParam('imageId')] }) },
  '/api/admin/places': {
    get: op('Admin · Places', 'Places, optionally filtered by destination', { admin: true, params: [q('destination_id', { schema: { type: 'integer' } })] }),
    post: op('Admin · Places', 'Add place', { admin: true, created: true, requestBody: body(place) }),
  },
  '/api/admin/places/{id}': {
    put: op('Admin · Places', 'Edit place', { admin: true, params: [idParam()], requestBody: body(place) }),
    delete: op('Admin · Places', 'Delete place', { admin: true, params: [idParam()] }),
  },
  '/api/admin/places/{id}/photos': { post: op('Admin · Places', 'Upload place photos', { admin: true, params: [idParam()], requestBody: form('images') }) },
  '/api/admin/places-reorder': { put: op('Admin · Places', 'Set display order (ids in new order)', { admin: true, requestBody: body({ ids: [3, 1, 2] }) }) },
  '/api/admin/packages': {
    get: op('Admin · Tour Packages', 'All packages', { admin: true }),
    post: op('Admin · Tour Packages', 'Create package with vehicles and day-wise stops', { admin: true, created: true, requestBody: body(pkg) }),
  },
  '/api/admin/packages/{id}': {
    get: op('Admin · Tour Packages', 'Package with itinerary', { admin: true, params: [idParam()] }),
    put: op('Admin · Tour Packages', 'Edit package (days/vehicles replace existing when sent)', { admin: true, params: [idParam()], requestBody: body(pkg) }),
    delete: op('Admin · Tour Packages', 'Delete package', { admin: true, params: [idParam()] }),
  },

  // ---------- Admin: services, settings, faqs, reviews ----------
  '/api/admin/services': { get: op('Admin · Website', 'All services', { admin: true }) },
  '/api/admin/services/{id}': { put: op('Admin · Website', 'Edit service text, icon, visibility', { admin: true, params: [idParam()], requestBody: body({ title: 'Airport Transfers', description: '…', icon: 'Plane', is_active: true }) }) },
  '/api/admin/settings': {
    get: op('Admin · Website', 'All site settings', { admin: true }),
    put: op('Admin · Website', 'Upsert settings (key → text)', { admin: true, requestBody: body({ phone: '+919740371016', admin_notify_email: 'ops@urbaniabangalore.com' }) }),
  },
  '/api/admin/faqs': { get: op('Admin · Website', 'All FAQs', { admin: true }), post: op('Admin · Website', 'Add FAQ', { admin: true, created: true, requestBody: body({ question: 'Q?', answer: 'A.', display_order: 0 }) }) },
  '/api/admin/faqs/{id}': { put: op('Admin · Website', 'Edit FAQ', { admin: true, params: [idParam()], requestBody: body({ answer: 'New answer' }) }), delete: op('Admin · Website', 'Delete FAQ', { admin: true, params: [idParam()] }) },
  '/api/admin/reviews': { get: op('Admin · Website', 'All reviews', { admin: true }), post: op('Admin · Website', 'Add review', { admin: true, created: true, requestBody: body({ initials: 'AS', name: 'Ananya Shah', trip: 'Coorg', text: 'Great trip' }) }) },
  '/api/admin/reviews/{id}': { put: op('Admin · Website', 'Edit review', { admin: true, params: [idParam()], requestBody: body({ text: 'Updated' }) }), delete: op('Admin · Website', 'Delete review', { admin: true, params: [idParam()] }) },

  // ---------- Admin: pricing ----------
  '/api/admin/pricing/vehicle-rates': { get: op('Admin · Pricing', 'All vehicles with their default and per-service rates', { admin: true }) },
  '/api/admin/pricing/rules': {
    get: op('Admin · Pricing', 'Global pricing rules (manager+)', { admin: true }),
    post: op('Admin · Pricing', 'Add rule (gst_percent, special_date_surcharge, …)', { admin: true, created: true, requestBody: body({ rule_key: 'special_date_surcharge', label: 'New Year peak', value_type: 'percent', value: 10, start_date: '2027-12-30', end_date: '2028-01-02', is_active: true }) }),
  },
  '/api/admin/pricing/rules/{id}': { put: op('Admin · Pricing', 'Edit rule', { admin: true, params: [idParam()], requestBody: body({ value: 12 }) }), delete: op('Admin · Pricing', 'Delete rule', { admin: true, params: [idParam()] }) },
  '/api/admin/pricing/local-packages': {
    get: op('Admin · Pricing', 'Local packages with prices', { admin: true }),
    post: op('Admin · Pricing', 'Add local package', { admin: true, created: true, requestBody: body({ name: '4 Hours / 40 KM', hours: 4, included_km: 40, extra_km_rate: 18, extra_hour_rate: 150, service_area: 'Bangalore city', prices: [{ vehicle_id: 3, price: 1800 }] }) }),
  },
  '/api/admin/pricing/local-packages/{id}': { put: op('Admin · Pricing', 'Edit local package', { admin: true, params: [idParam()], requestBody: body({ included_km: 50 }) }), delete: op('Admin · Pricing', 'Delete local package', { admin: true, params: [idParam()] }) },

  // ---------- Admin: notifications ----------
  '/api/admin/notifications': { get: op('Admin · Notifications', 'WhatsApp outbox: message text + click-to-send link', { admin: true, params: [q('status', { description: 'pending | sent | failed' }), q('audience', { description: 'customer | admin' })] }) },
  '/api/admin/notifications/{id}/sent': { patch: op('Admin · Notifications', 'Mark a message as sent after sending it manually', { admin: true, params: [idParam()] }) },

  // ---------- Admin: bookings ----------
  '/api/admin/bookings': { get: op('Admin · Bookings', 'Booking list with filters + pagination', { admin: true, params: [q('status'), q('service'), q('q', { description: 'reference / name / mobile' }), q('from', { schema: { type: 'string', format: 'date' } }), q('to', { schema: { type: 'string', format: 'date' } }), q('page', { schema: { type: 'integer' } }), q('size', { schema: { type: 'integer' } })] }) },
  '/api/admin/bookings/{id}': { get: op('Admin · Bookings', 'Full booking: stops, vehicles, fares, quotations, status history', { admin: true, params: [idParam()] }) },
  '/api/admin/bookings/{id}/status': { patch: op('Admin · Bookings', 'Change status (validated transitions; confirming checks vehicle overlap)', { admin: true, params: [idParam()], requestBody: body({ status: 'confirmed', note: 'Vehicle allotted' }) }) },
  '/api/admin/bookings/{id}/notes': { patch: op('Admin · Bookings', 'Internal notes', { admin: true, params: [idParam()], requestBody: body({ admin_notes: 'Call customer' }) }) },
  '/api/admin/bookings/{id}/vehicles': { put: op('Admin · Bookings', 'Re-assign vehicles (manager+)', { admin: true, params: [idParam()], requestBody: body({ vehicle_ids: [3, 4] }) }) },
  '/api/admin/bookings/{id}/quotations': { post: op('Admin · Bookings', 'Create/send quotation (totals computed server-side, manager+)', { admin: true, created: true, params: [idParam()], requestBody: body({ lines: [{ label: 'Vehicle fare', amount: 12000 }, { label: 'Tolls (actual)', amount: 650 }], gst_percent: 5, valid_until: '2027-01-10', terms: 'Valid 7 days', send: true }) }) },
};

export const openapi = {
  openapi: '3.0.3',
  info: { title: 'Urbania Bangalore API', version: '1.0.0', description: 'Booking, fleet, destinations and admin API. Admin routes: POST /api/admin/auth/login, then click **Authorize** and paste the token.' },
  servers: [{ url: '/' }],
  tags: ['Public', 'Estimates', 'Bookings', 'Admin · Auth', 'Admin · Dashboard', 'Admin · Fleet', 'Admin · Destinations', 'Admin · Places', 'Admin · Tour Packages', 'Admin · Pricing', 'Admin · Bookings', 'Admin · Notifications', 'Admin · Website'].map((name) => ({ name })),
  paths,
  components: {
    securitySchemes: { bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' } },
    schemas: { Success: { type: 'object', properties: { success: { type: 'boolean' }, data: {} } } },
    responses: {
      Validation: { description: 'Validation failed', content: { [J]: { example: { success: false, message: 'Validation failed', errors: [{ field: 'start_date', message: 'Journey date cannot be in the past' }] } } } },
      Unauthorized: { description: 'Missing/invalid token' },
      Forbidden: { description: 'Role not allowed' },
    },
  },
};
