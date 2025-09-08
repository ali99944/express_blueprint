"use strict";
// src/middlewares/security/csrfMiddleware.ts
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.csrfMiddleware = csrfMiddleware;
exports.csrfMiddlewareAPI = csrfMiddlewareAPI;
exports.csrfMiddlewareCookie = csrfMiddlewareCookie;
exports.csrfMiddlewareConditional = csrfMiddlewareConditional;
exports.csrfTokenMiddleware = csrfTokenMiddleware;
exports.csrfErrorHandler = csrfErrorHandler;
exports.csrfMiddlewareDev = csrfMiddlewareDev;
exports.csrfMiddlewareDoubleSubmit = csrfMiddlewareDoubleSubmit;
exports.generateCSRFToken = generateCSRFToken;
const csurf_1 = __importDefault(require("csurf"));
/**
 * Default CSRF configuration
 */
const defaultConfig = {
    cookie: {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'strict',
        maxAge: 3600000, // 1 hour
    },
    ignoreMethods: ['GET', 'HEAD', 'OPTIONS'],
    sessionKey: 'csrfSecret',
};
/**
 * Creates CSRF protection middleware
 *
 * Cross-Site Request Forgery (CSRF) protection prevents unauthorized
 * commands from being transmitted from a user that the web application trusts.
 * This middleware generates and validates CSRF tokens for state-changing operations.
 *
 * @param config - CSRF configuration options
 * @returns Express middleware function
 *
 * @example
 * ```typescript
 * import { csrfMiddleware } from './middlewares';
 * import cookieParser from 'cookie-parser';
 * import session from 'express-session';
 *
 * // Setup session/cookies first
 * app.use(cookieParser());
 * app.use(session({ secret: 'your-secret', resave: false, saveUninitialized: false }));
 *
 * // Add CSRF protection
 * app.use(csrfMiddleware());
 *
 * // Provide CSRF token to frontend
 * app.get('/api/csrf-token', (req, res) => {
 *   res.json({ csrfToken: req.csrfToken() });
 * });
 * ```
 */
function csrfMiddleware(config = {}) {
    const finalConfig = { ...defaultConfig, ...config };
    // Create the base CSRF middleware
    const csrfProtection = (0, csurf_1.default)({
        cookie: finalConfig.cookie,
        ignoreMethods: finalConfig.ignoreMethods,
        value: finalConfig.value,
        sessionKey: finalConfig.sessionKey,
    });
    // Return wrapped middleware that handles skip logic
    return (req, res, next) => {
        // Skip CSRF protection if configured
        if (finalConfig.skip && finalConfig.skip(req)) {
            return next();
        }
        csrfProtection(req, res, next);
    };
}
/**
 * CSRF protection for API endpoints
 * Expects token in X-CSRF-Token header
 */
function csrfMiddlewareAPI() {
    return csrfMiddleware({
        cookie: false, // Use session instead of cookies for APIs
        value: (req) => {
            // Check multiple possible locations for the token
            return (req.headers['x-csrf-token'] ||
                req.headers['x-xsrf-token'] ||
                req.body._csrf ||
                req.query._csrf);
        },
    });
}
/**
 * CSRF protection with cookie-based tokens
 * Suitable for traditional web applications
 */
function csrfMiddlewareCookie() {
    return csrfMiddleware({
        cookie: {
            key: '_csrf',
            httpOnly: true,
            secure: process.env.NODE_ENV === 'production',
            sameSite: 'strict',
            maxAge: 3600000, // 1 hour
        },
        value: (req) => {
            return (req.headers['x-csrf-token'] ||
                req.body._csrf ||
                req.query._csrf);
        },
    });
}
/**
 * Conditional CSRF protection
 * Skips CSRF for API routes and applies to web routes
 */
function csrfMiddlewareConditional() {
    return csrfMiddleware({
        skip: (req) => {
            // Skip CSRF for API routes
            if (req.path.startsWith('/api/')) {
                return true;
            }
            // Skip CSRF for webhook endpoints
            if (req.path.startsWith('/webhooks/')) {
                return true;
            }
            // Skip CSRF for health checks
            if (req.path === '/health' || req.path === '/status') {
                return true;
            }
            return false;
        },
    });
}
/**
 * Middleware to expose CSRF token to templates/frontend
 * Should be used after CSRF middleware is applied
 */
function csrfTokenMiddleware() {
    return (req, res, next) => {
        try {
            // Make CSRF token available in response locals for templates
            if (typeof req.body.csrfToken === 'function') {
                res.locals.csrfToken = req.body.csrfToken();
            }
            next();
        }
        catch (error) {
            next(error);
        }
    };
}
/**
 * Error handler specifically for CSRF errors
 * Provides user-friendly error messages
 */
function csrfErrorHandler() {
    return (err, req, res, next) => {
        if (err.code === 'EBADCSRFTOKEN') {
            res.status(403).json({
                error: 'Invalid or missing CSRF token',
                code: 'CSRF_TOKEN_INVALID',
                message: 'The request could not be processed due to an invalid security token. Please refresh the page and try again.',
            });
        }
        else {
            next(err);
        }
    };
}
/**
 * Development CSRF middleware - more lenient for testing
 * ⚠️ WARNING: Only use in development environments!
 */
function csrfMiddlewareDev() {
    if (process.env.NODE_ENV === 'production') {
        throw new Error('Development CSRF middleware should not be used in production!');
    }
    return csrfMiddleware({
        cookie: {
            secure: false, // Allow HTTP in development
            sameSite: 'lax',
        },
        skip: (req) => {
            // Skip CSRF for testing endpoints in development
            return req.path.startsWith('/test/') || req.headers['x-test-mode'] === 'true';
        },
    });
}
/**
 * Double Submit Cookie pattern for CSRF protection
 * Alternative implementation that doesn't require server-side session storage
 */
function csrfMiddlewareDoubleSubmit() {
    const crypto = require('crypto');
    return (req, res, next) => {
        // Skip for safe methods
        if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
            return next();
        }
        const tokenFromCookie = req.cookies.csrfToken;
        const tokenFromHeader = req.headers['x-csrf-token'];
        if (!tokenFromCookie || !tokenFromHeader || tokenFromCookie !== tokenFromHeader) {
            return res.status(403).json({
                error: 'CSRF token mismatch',
                code: 'CSRF_TOKEN_MISMATCH',
            });
        }
        next();
    };
}
/**
 * Generates a new CSRF token
 * Utility function for manual token generation
 */
function generateCSRFToken() {
    const crypto = require('crypto');
    return crypto.randomBytes(32).toString('hex');
}
