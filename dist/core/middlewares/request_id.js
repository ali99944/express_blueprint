"use strict";
// src/middlewares/observability/requestIdMiddleware.ts
Object.defineProperty(exports, "__esModule", { value: true });
exports.requestIdMiddleware = requestIdMiddleware;
exports.hierarchicalRequestIdMiddleware = hierarchicalRequestIdMiddleware;
exports.correlationIdMiddleware = correlationIdMiddleware;
exports.performantRequestIdMiddleware = performantRequestIdMiddleware;
exports.devRequestIdMiddleware = devRequestIdMiddleware;
exports.loggingRequestIdMiddleware = loggingRequestIdMiddleware;
exports.getRequestId = getRequestId;
exports.getCorrelationId = getCorrelationId;
const uuid_1 = require("uuid");
const crypto_1 = require("crypto");
/**
 * Default request ID configuration
 */
const defaultConfig = {
    headerName: 'X-Request-ID',
    responseHeader: 'X-Request-ID',
    requestProperty: 'requestId',
    generator: 'uuid4',
    setResponseHeader: true,
    trustClientId: true,
    maxClientIdLength: 128,
};
/**
 * Generates a nanoid-style ID
 */
function generateNanoId(length = 21) {
    const alphabet = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
    const bytes = (0, crypto_1.randomBytes)(length);
    let id = '';
    for (let i = 0; i < length; i++) {
        id += alphabet[bytes[i] % alphabet.length];
    }
    return id;
}
/**
 * Validates client-provided request ID
 */
function isValidClientId(id, maxLength) {
    if (!id || typeof id !== 'string')
        return false;
    if (id.length > maxLength)
        return false;
    // Only allow alphanumeric characters, hyphens, and underscores
    return /^[a-zA-Z0-9_-]+$/.test(id);
}
/**
 * Creates a request ID middleware
 *
 * This middleware assigns a unique identifier to each HTTP request,
 * which is useful for request tracing, logging correlation, and debugging
 * across distributed systems.
 *
 * @param config - Request ID configuration options
 * @returns Express middleware function
 *
 * @example
 * ```typescript
 * import { requestIdMiddleware } from './middlewares';
 *
 * // Basic usage with UUID v4
 * app.use(requestIdMiddleware());
 *
 * // Custom configuration
 * app.use(requestIdMiddleware({
 *   generator: 'nanoid',
 *   prefix: 'req_',
 *   trustClientId: false // Always generate new IDs
 * }));
 *
 * // Custom generator
 * app.use(requestIdMiddleware({
 *   generator: 'custom',
 *   customGenerator: (req) => `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`
 * }));
 *
 * // Access request ID in routes
 * app.get('/api/data', (req, res) => {
 *   console.log('Processing request:', req.requestId);
 *   res.json({ requestId: req.requestId, data: 'example' });
 * });
 * ```
 */
function requestIdMiddleware(config = {}) {
    const finalConfig = { ...defaultConfig, ...config };
    return (req, res, next) => {
        let requestId;
        // Check if client provided a request ID
        if (finalConfig.trustClientId) {
            const clientId = req.get(finalConfig.headerName);
            if (clientId && isValidClientId(clientId, finalConfig.maxClientIdLength)) {
                requestId = clientId;
            }
        }
        // Generate new request ID if needed
        if (!requestId) {
            switch (finalConfig.generator) {
                case 'uuid1':
                    requestId = (0, uuid_1.v1)();
                    break;
                case 'uuid4':
                    requestId = (0, uuid_1.v4)();
                    break;
                case 'nanoid':
                    requestId = generateNanoId();
                    break;
                case 'custom':
                    if (finalConfig.customGenerator) {
                        requestId = finalConfig.customGenerator(req);
                    }
                    else {
                        throw new Error('Custom generator function is required when using "custom" generator');
                    }
                    break;
                default:
                    if (typeof finalConfig.generator === 'function') {
                        requestId = finalConfig.generator(req);
                    }
                    else {
                        requestId = (0, uuid_1.v4)();
                    }
            }
            // Add prefix if configured
            if (finalConfig.prefix) {
                requestId = finalConfig.prefix + requestId;
            }
        }
        // Store request ID in request object
        req[finalConfig.requestProperty] = requestId;
        // Set response header if configured
        if (finalConfig.setResponseHeader && finalConfig.responseHeader) {
            res.set(finalConfig.responseHeader, requestId);
        }
        next();
    };
}
/**
 * Hierarchical request ID middleware
 * Creates nested request IDs for sub-requests (useful for microservices)
 */
function hierarchicalRequestIdMiddleware(config = {}) {
    const finalConfig = { ...defaultConfig, ...config };
    return (req, res, next) => {
        const parentId = req.get('X-Parent-Request-ID');
        const existingId = req.get(finalConfig.headerName);
        let requestId;
        if (existingId && finalConfig.trustClientId) {
            requestId = existingId;
        }
        else {
            const baseId = (0, uuid_1.v4)().split('-')[0]; // Use first part of UUID for brevity
            requestId = parentId ? `${parentId}.${baseId}` : baseId;
        }
        req[finalConfig.requestProperty] = requestId;
        if (finalConfig.setResponseHeader) {
            res.set(finalConfig.responseHeader, requestId);
        }
        next();
    };
}
/**
 * Correlation ID middleware
 * Handles both request ID and correlation ID for distributed tracing
 */
function correlationIdMiddleware(config = {}) {
    const { requestIdConfig = {}, correlationIdHeader = 'X-Correlation-ID', setCorrelationIdHeader = true, } = config;
    const requestIdMw = requestIdMiddleware(requestIdConfig);
    return (req, res, next) => {
        // First, set up request ID
        requestIdMw(req, res, () => {
            // Handle correlation ID
            let correlationId = req.get(correlationIdHeader);
            if (!correlationId) {
                // Use request ID as correlation ID if none provided
                correlationId = req[requestIdConfig.requestProperty || 'requestId'];
            }
            // Store correlation ID
            req.correlationId = correlationId;
            // Set response header
            if (setCorrelationIdHeader) {
                res.set(correlationIdHeader, correlationId);
            }
            next();
        });
    };
}
/**
 * Request ID middleware optimized for high-performance scenarios
 */
function performantRequestIdMiddleware() {
    // Pre-generate a pool of IDs for better performance
    let idPool = [];
    let poolIndex = 0;
    const POOL_SIZE = 1000;
    function refillPool() {
        for (let i = 0; i < POOL_SIZE; i++) {
            idPool[i] = (0, uuid_1.v4)();
        }
        poolIndex = 0;
    }
    // Initial pool creation
    refillPool();
    return (req, res, next) => {
        // Refill pool if running low
        if (poolIndex >= POOL_SIZE - 10) {
            setImmediate(refillPool);
        }
        const requestId = idPool[poolIndex++];
        req.requestId = requestId;
        res.set('X-Request-ID', requestId);
        next();
    };
}
/**
 * Request ID middleware for development with human-readable IDs
 */
function devRequestIdMiddleware() {
    let counter = 0;
    const startTime = Date.now();
    return requestIdMiddleware({
        generator: 'custom',
        customGenerator: (req) => {
            const timestamp = Date.now() - startTime;
            const count = ++counter;
            const method = req.method.toLowerCase();
            const path = req.path.replace(/[^a-zA-Z0-9]/g, '_').substring(0, 10);
            return `${method}_${path}_${timestamp}_${count}`;
        },
        prefix: 'dev_',
    });
}
/**
 * Request ID middleware with request context logging
 */
function loggingRequestIdMiddleware(logger) {
    const requestIdMw = requestIdMiddleware();
    return (req, res, next) => {
        requestIdMw(req, res, () => {
            const requestId = req.requestId;
            // Add to logger context if logger supports it
            if (logger && logger.child) {
                req.logger = logger.child({ requestId });
            }
            // Add request start time for duration tracking
            req.startTime = Date.now();
            // Log request completion
            res.on('finish', () => {
                const duration = Date.now() - req.startTime;
                if (req.logger) {
                    req.logger.info('Request completed', {
                        method: req.method,
                        path: req.path,
                        statusCode: res.statusCode,
                        duration: `${duration}ms`,
                    });
                }
            });
            next();
        });
    };
}
/**
 * Utility function to get request ID from request object
 */
function getRequestId(req, property = 'requestId') {
    return req[property];
}
/**
 * Utility function to get correlation ID from request object
 */
function getCorrelationId(req) {
    return req.correlationId;
}
