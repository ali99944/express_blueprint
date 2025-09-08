"use strict";
// src/middlewares/auth/authMiddleware.ts
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.authMiddleware = authMiddleware;
exports.strictAuthMiddleware = strictAuthMiddleware;
exports.optionalAuthMiddleware = optionalAuthMiddleware;
exports.apiKeyAuthMiddleware = apiKeyAuthMiddleware;
exports.multiAuthMiddleware = multiAuthMiddleware;
exports.sessionAuthMiddleware = sessionAuthMiddleware;
exports.isAuthenticated = isAuthenticated;
exports.getUserId = getUserId;
exports.getUserRoles = getUserRoles;
exports.getUserPermissions = getUserPermissions;
const jsonwebtoken_1 = __importDefault(require("jsonwebtoken"));
/**
 * Default authentication configuration
 */
const defaultConfig = {
    secret: process.env.JWT_SECRET || 'your-secret-key',
    algorithm: 'HS256',
    required: true,
    jwtOptions: {
        issuer: process.env.JWT_ISSUER,
        audience: process.env.JWT_AUDIENCE,
    },
};
/**
 * Default token extractors
 */
const defaultTokenExtractors = [
    // Extract from Authorization header (Bearer token)
    (req) => {
        const authHeader = req.get('Authorization');
        if (authHeader && authHeader.startsWith('Bearer ')) {
            return authHeader.substring(7);
        }
        return null;
    },
    // Extract from X-Access-Token header
    (req) => {
        return req.get('X-Access-Token') || null;
    },
    // Extract from query parameter
    (req) => {
        return req.query.access_token || null;
    },
    // Extract from cookies
    (req) => {
        return req.cookies?.access_token || null;
    },
];
/**
 * Extracts JWT token from request using configured extractors
 */
function extractToken(req, extractors) {
    for (const extractor of extractors) {
        const token = extractor(req);
        if (token) {
            return token;
        }
    }
    return null;
}
/**
 * Verifies JWT token and returns payload
 */
async function verifyToken(token, config) {
    return new Promise((resolve, reject) => {
        if (config.tokenValidator) {
            config.tokenValidator(token)
                .then(payload => {
                if (payload) {
                    resolve(payload);
                }
                else {
                    reject(new Error('Invalid token'));
                }
            })
                .catch(reject);
        }
        else {
            jsonwebtoken_1.default.verify(token, config.secret, {
                algorithms: [config.algorithm],
                ...config.jwtOptions,
            }, (err, decoded) => {
                if (err) {
                    reject(err);
                }
                else {
                    resolve(decoded);
                }
            });
        }
    });
}
/**
 * Creates an authentication middleware
 *
 * This middleware handles JWT-based authentication by extracting and verifying
 * tokens from various sources (headers, query params, cookies). It populates
 * the request object with user information for authenticated requests.
 *
 * @param config - Authentication configuration options
 * @returns Express middleware function
 *
 * @example
 * ```typescript
 * import { authMiddleware } from './middlewares';
 *
 * // Basic authentication - requires valid JWT
 * app.use('/api/protected', authMiddleware());
 *
 * // Optional authentication - allows both authenticated and anonymous requests
 * app.use('/api/public', authMiddleware({ required: false }));
 *
 * // Custom token validation
 * app.use(authMiddleware({
 *   tokenValidator: async (token) => {
 *     // Custom validation logic (e.g., check against database)
 *     const user = await validateTokenInDatabase(token);
 *     return user ? {
 *       id: user.id,
 *       email: user.email,
 *       roles: user.roles,
 *       permissions: user.permissions
 *     } : null;
 *   }
 * }));
 *
 * // Access user in routes
 * app.get('/api/profile', (req, res) => {
 *   if (req.user) {
 *     res.json({ user: req.user });
 *   } else {
 *     res.status(401).json({ error: 'Authentication required' });
 *   }
 * });
 * ```
 */
function authMiddleware(config = {}) {
    const finalConfig = { ...defaultConfig, ...config };
    const tokenExtractors = finalConfig.tokenExtractors || defaultTokenExtractors;
    return async (req, res, next) => {
        try {
            // Skip authentication if configured
            if (finalConfig.skip && finalConfig.skip(req)) {
                return next();
            }
            // Extract token from request
            const token = extractToken(req, tokenExtractors);
            if (!token) {
                if (finalConfig.required) {
                    return res.status(401).json({
                        error: 'Authentication token required',
                        code: 'MISSING_TOKEN',
                    });
                }
                else {
                    // Optional authentication - continue without user
                    return next();
                }
            }
            try {
                // Verify and decode token
                const payload = await verifyToken(token, finalConfig);
                // Populate request with user information
                req.user = {
                    id: payload.id,
                    email: payload.email,
                    roles: payload.roles || [],
                    permissions: payload.permissions || [],
                };
                next();
            }
            catch (tokenError) {
                if (finalConfig.required) {
                    return res.status(401).json({
                        error: 'Invalid or expired token',
                        code: 'INVALID_TOKEN',
                        details: process.env.NODE_ENV === 'development' ? tokenError.message : undefined,
                    });
                }
                else {
                    // Optional authentication - continue without user even if token is invalid
                    next();
                }
            }
        }
        catch (error) {
            if (finalConfig.errorHandler) {
                return finalConfig.errorHandler(error, req, res, next);
            }
            res.status(500).json({
                error: 'Authentication error',
                code: 'AUTH_ERROR',
            });
        }
    };
}
/**
 * Strict authentication middleware - always requires valid token
 */
function strictAuthMiddleware(config = {}) {
    return authMiddleware({ ...config, required: true });
}
/**
 * Optional authentication middleware - allows anonymous access
 */
function optionalAuthMiddleware(config = {}) {
    return authMiddleware({ ...config, required: false });
}
/**
 * API key authentication middleware
 * Alternative to JWT for service-to-service communication
 */
function apiKeyAuthMiddleware(config = {}) {
    const { apiKeys = [], headerName = 'X-API-Key', queryParam = 'api_key', required = true, keyValidator, } = config;
    return async (req, res, next) => {
        const apiKey = req.get(headerName) || req.query[queryParam];
        if (!apiKey) {
            if (required) {
                return res.status(401).json({
                    error: 'API key required',
                    code: 'MISSING_API_KEY',
                });
            }
            return next();
        }
        try {
            let isValid = false;
            if (keyValidator) {
                isValid = await keyValidator(apiKey);
            }
            else {
                isValid = apiKeys.includes(apiKey);
            }
            if (!isValid) {
                return res.status(401).json({
                    error: 'Invalid API key',
                    code: 'INVALID_API_KEY',
                });
            }
            // Set a simple user object for API key authentication
            req.user = {
                id: 'api-key-user',
                email: 'api@service.com',
                roles: ['api'],
                permissions: ['api:access'],
            };
            next();
        }
        catch (error) {
            res.status(500).json({
                error: 'API key validation error',
                code: 'API_KEY_ERROR',
            });
        }
    };
}
/**
 * Multi-strategy authentication middleware
 * Supports both JWT and API key authentication
 */
function multiAuthMiddleware(config = {}) {
    const jwtAuth = authMiddleware({ ...config.jwtConfig, required: false });
    const apiKeyAuth = apiKeyAuthMiddleware({ ...config.apiKeyConfig, required: false });
    const required = config.required ?? true;
    return async (req, res, next) => {
        // Try JWT authentication first
        jwtAuth(req, res, (jwtError) => {
            if (req.user) {
                // JWT authentication successful
                return next();
            }
            // Try API key authentication
            apiKeyAuth(req, res, (apiKeyError) => {
                if (req.user) {
                    // API key authentication successful
                    return next();
                }
                // Both authentication methods failed
                if (required) {
                    return res.status(401).json({
                        error: 'Authentication required',
                        code: 'AUTHENTICATION_FAILED',
                        supportedMethods: ['Bearer Token', 'API Key'],
                    });
                }
                // Optional authentication - continue without user
                next();
            });
        });
    };
}
/**
 * Session-based authentication middleware
 * For traditional session-based authentication
 */
function sessionAuthMiddleware(config = {}) {
    const { sessionKey = 'userId', required = true, userLoader, } = config;
    return async (req, res, next) => {
        const userId = req.session?.[sessionKey];
        if (!userId) {
            if (required) {
                return res.status(401).json({
                    error: 'Authentication required',
                    code: 'NO_SESSION',
                });
            }
            return next();
        }
        try {
            if (userLoader) {
                const user = await userLoader(userId);
                if (!user) {
                    if (required) {
                        return res.status(401).json({
                            error: 'Invalid session',
                            code: 'INVALID_SESSION',
                        });
                    }
                    return next();
                }
                req.user = user;
            }
            else {
                req.user = { id: userId, email: '', roles: [], permissions: [] };
            }
            next();
        }
        catch (error) {
            res.status(500).json({
                error: 'Session validation error',
                code: 'SESSION_ERROR',
            });
        }
    };
}
/**
 * Utility function to check if request is authenticated
 */
function isAuthenticated(req) {
    return !!req.user;
}
/**
 * Utility function to get user ID from request
 */
function getUserId(req) {
    return req.user?.id;
}
/**
 * Utility function to get user roles from request
 */
function getUserRoles(req) {
    return req.user?.roles || [];
}
/**
 * Utility function to get user permissions from request
 */
function getUserPermissions(req) {
    return req.user?.permissions || [];
}
