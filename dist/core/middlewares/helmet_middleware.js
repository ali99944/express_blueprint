"use strict";
// src/middlewares/security/helmetMiddleware.ts
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.helmetMiddleware = helmetMiddleware;
exports.helmetMiddlewareDev = helmetMiddlewareDev;
exports.helmetMiddlewareStrict = helmetMiddlewareStrict;
const helmet_1 = __importDefault(require("helmet"));
/**
 * Default security configuration for Helmet
 */
const defaultConfig = {
    contentSecurityPolicy: {
        directives: {
            defaultSrc: ["'self'"],
            styleSrc: ["'self'", "'unsafe-inline'"],
            scriptSrc: ["'self'"],
            imgSrc: ["'self'", "data:", "https:"],
            connectSrc: ["'self'"],
            fontSrc: ["'self'"],
            objectSrc: ["'none'"],
            mediaSrc: ["'self'"],
            frameSrc: ["'none'"],
        },
    },
    crossOriginEmbedderPolicy: false, // Can break some functionality
    hsts: {
        maxAge: 31536000, // 1 year
        includeSubDomains: true,
        preload: true,
    },
    frameguard: { action: 'deny' },
    referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
};
/**
 * Creates a Helmet middleware instance with security headers
 *
 * Helmet helps secure Express apps by setting various HTTP headers:
 * - Content Security Policy (CSP)
 * - HTTP Strict Transport Security (HSTS)
 * - X-Frame-Options
 * - X-Content-Type-Options
 * - X-XSS-Protection
 * - And many more...
 *
 * @param config - Optional configuration to override defaults
 * @returns Express middleware function
 *
 * @example
 * ```typescript
 * import { helmetMiddleware } from './middlewares';
 *
 * app.use(helmetMiddleware({
 *   contentSecurityPolicy: {
 *     directives: {
 *       defaultSrc: ["'self'"],
 *       styleSrc: ["'self'", "https://fonts.googleapis.com"]
 *     }
 *   }
 * }));
 * ```
 */
function helmetMiddleware(config = {}) {
    const finalConfig = { ...defaultConfig, ...config };
    return (0, helmet_1.default)(finalConfig);
}
/**
 * Development-friendly Helmet configuration
 * More permissive CSP for development environments
 */
function helmetMiddlewareDev() {
    return helmetMiddleware({
        contentSecurityPolicy: {
            directives: {
                defaultSrc: ["'self'"],
                styleSrc: ["'self'", "'unsafe-inline'", "https:"],
                scriptSrc: ["'self'", "'unsafe-inline'", "'unsafe-eval'"],
                imgSrc: ["'self'", "data:", "https:", "http:"],
                connectSrc: ["'self'", "ws:", "wss:", "https:", "http:"],
            },
        },
        hsts: false, // Disable HSTS in development
    });
}
/**
 * Strict production Helmet configuration
 * Very restrictive CSP for maximum security
 */
function helmetMiddlewareStrict() {
    return helmetMiddleware({
        contentSecurityPolicy: {
            directives: {
                defaultSrc: ["'self'"],
                styleSrc: ["'self'"],
                scriptSrc: ["'self'"],
                imgSrc: ["'self'", "data:"],
                connectSrc: ["'self'"],
                fontSrc: ["'self'"],
                objectSrc: ["'none'"],
                mediaSrc: ["'none'"],
                frameSrc: ["'none'"],
                baseUri: ["'self'"],
                formAction: ["'self'"],
                upgradeInsecureRequests: [],
            },
            reportOnly: false,
        },
        hsts: {
            maxAge: 63072000, // 2 years
            includeSubDomains: true,
            preload: true,
        },
    });
}
