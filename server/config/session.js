import session from 'express-session';
import mysqlStoreFactory from 'express-mysql-session';
import { sendApiError, sendAuthUnavailable } from '../middleware/error-handler.js';

const MysqlStore = mysqlStoreFactory(session);
const cookieName = 'learning_bridge.sid';

export function createMysqlSessionStore(pool, maxAgeMs) {
  return new MysqlStore({
    createDatabaseTable: false,
    clearExpired: false,
    endConnectionOnClose: false,
    expiration: maxAgeMs,
    schema: { tableName: 'auth_sessions' }
  }, pool);
}

export function scheduleExpiredSessionCleanup(pool) {
  // Keep transient MySQL failures from rejecting out of the store's own interval.
  const interval = setInterval(() => {
    void pool.execute('DELETE FROM auth_sessions WHERE expires < UNIX_TIMESTAMP()').catch(() => {
      console.error('Could not remove expired authentication sessions.');
    });
  }, 15 * 60_000);
  interval.unref();
  return () => clearInterval(interval);
}

export function createSessionAccess(store, config) {
  if (!store) throw new Error('A session store must be provided.');
  const attributes = { httpOnly: true, sameSite: 'lax', secure: config.secure, path: '/' };
  const handle = session({
    name: cookieName,
    secret: config.secret,
    store,
    saveUninitialized: false,
    resave: false,
    rolling: true,
    cookie: { ...attributes, maxAge: config.maxAgeMs }
  });

  return {
    requireSecure(req, res, next) {
      if (!config.secure || req.secure) return next();
      return sendApiError(res, 403, 'HTTPS_REQUIRED', 'Authentication requires HTTPS.');
    },
    load(req, res, next) {
      handle(req, res, error => {
        if (error) return sendAuthUnavailable(res);
        next();
      });
    },
    clearCookie(res) {
      res.clearCookie(cookieName, attributes);
    }
  };
}

export function sessionAction(req, method) {
  return new Promise((resolve, reject) => {
    req.session[method](error => error ? reject(error) : resolve());
  });
}
