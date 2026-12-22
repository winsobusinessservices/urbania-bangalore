export const validate = (schema, src = 'body') => (req, _res, next) => {
  try { req[src] = schema.parse(req[src]); next(); } catch (e) { next(e); }
};
