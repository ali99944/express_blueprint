"use strict";
// src/middlewares/observability/loggerMiddleware.ts
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.loggerMiddleware = loggerMiddleware;
exports.errorLoggerMiddleware = errorLoggerMiddleware;
exports.loggerMiddlewareDev = loggerMiddlewareDev;
exports.loggerMiddlewareProduction = loggerMiddlewareProduction;
exports.securityLoggerMiddleware = securityLoggerMiddleware;
const winston_1 = __importDefault(require("winston"));
/**
 * Default logger configuration
 */
const defaultConfig = {
    level: 'info',
    logBody: false,
    logResponse: false,
    maxBodySize: 1024, // 1KB
    excludeFields: ['password', 'token', 'authorization', 'cookie', 'secret'],
    logUser: true,
};
/**
 * Creates default Winston logger if none provided
 */
function createDefaultLogger() {
    return winston_1.default.createLogger({
        level: 'info',
        format: winston_1.default.format.combine(winston_1.default.format.timestamp(), winston_1.default.format.errors({ stack: true }), winston_1.default.format.json()),
        defaultMeta: { service: 'express-app' },
        transports: [
            new winston_1.default.transports.Console({
                format: winston_1.default.format.combine(winston_1.default.format.colorize(), winston_1.default.format.simple())
            }),
            new winston_1.default.transports.File({
                filename: 'logs/error.log',
                level: 'error',
                format: winston_1.default.format.json()
            }),
            new winston_1.default.transports.File({
                filename: 'logs/combined.log',
                format: winston_1.default.format.json()
            })
        ],
    });
}
/**
 * Sanitizes object by removing sensitive fields
 */
function sanitizeObject(obj, excludeFields) {
    if (!obj || typeof obj !== 'object')
        return obj;
    const sanitized = { ...obj };
    for (const field of excludeFields) {
        if (field in sanitized) {
            sanitized[field] = '[REDACTED]';
        }
    }
    return sanitized;
}
/**
 * Truncates large objects/strings for logging
 */
function truncateForLogging(data, maxSize) {
    const str = typeof data === 'string' ? data : JSON.stringify(data);
    if (str.length > maxSize) {
        return str.substring(0, maxSize) + '... (truncated)';
    }
    return data;
}
/**
 * Creates a request logging middleware
 *
 * This middleware logs HTTP requests and responses using Winston logger,
 * providing detailed information about each request for monitoring and debugging.
 *
 * @param config - Logger configuration options
 * @returns Express middleware function
 *
 * @example
 * ```typescript
 * import { loggerMiddleware } from './middlewares';
 * import winston from 'winston';
 *
 * // Basic logging
 * app.use(loggerMiddleware());
 *
 * // Custom logger with body logging
 * const customLogger = winston.createLogger({
 *   level: 'debug',
 *   transports: [new winston.transports.Console()]
 * });
 *
 * app.use(loggerMiddleware({
 *   logger: customLogger,
 *   logBody: true,
 *   excludeFields: ['password', 'creditCard']
 * }));
 *
 * // Skip logging for health checks
 * app.use(loggerMiddleware({
 *   skip: (req, res) => req.path === '/health'
 * }));
 * ```
 */
function loggerMiddleware(config = {}) {
    const finalConfig = { ...defaultConfig, ...config };
    const logger = finalConfig.logger || createDefaultLogger();
    return (req, res, next) => {
        // Skip logging if configured
        if (finalConfig.skip && finalConfig.skip(req, res)) {
            return next();
        }
        const startTime = Date.now();
        const requestId = req.requestId || 'unknown';
        // Log request
        const requestLog = {
            requestId,
            method: req.method,
            url: req.url,
            path: req.path,
            ip: req.ip,
            userAgent: req.get('User-Agent'),
            timestamp: new Date().toISOString(),
        };
        // Add user info if available and configured
        if (finalConfig.logUser && req.user) {
            requestLog.user = {
                id: req.user.id,
                email: req.user.email,
                roles: req.user.roles,
            };
        }
        // Add request body if configured
        if (finalConfig.logBody && req.body) {
            const sanitizedBody = sanitizeObject(req.body, finalConfig.excludeFields);
            requestLog.body = truncateForLogging(sanitizedBody, finalConfig.maxBodySize);
        }
        // Log query parameters
        if (Object.keys(req.query).length > 0) {
            requestLog.query = truncateForLogging(req.query, finalConfig.maxBodySize);
        }
        logger.log(finalConfig.level, 'HTTP Request', requestLog);
        // Hook into response finish event
        const originalSend = res.send;
        let responseBody;
        if (finalConfig.logResponse) {
            res.send = function (body) {
                responseBody = body;
                return originalSend.call(this, body);
            };
        }
        res.on('finish', () => {
            const endTime = Date.now();
            const responseTime = endTime - startTime;
            const responseLog = {
                requestId,
                method: req.method,
                url: req.url,
                statusCode: res.statusCode,
                responseTime: `${responseTime}ms`,
                contentLength: res.get('Content-Length'),
                timestamp: new Date().toISOString(),
            };
            // Add response body if configured
            if (finalConfig.logResponse && responseBody) {
                responseLog.responseBody = truncateForLogging(responseBody, finalConfig.maxBodySize);
            }
            // Determine log level based on status code
            let logLevel = finalConfig.level;
            if (res.statusCode >= 500) {
                logLevel = 'error';
            }
            else if (res.statusCode >= 400) {
                logLevel = 'warn';
            }
            logger.log(logLevel, 'HTTP Response', responseLog);
        });
        next();
    };
}
/**
 * Error logging middleware
 * Specifically logs application errors with stack traces
 */
function errorLoggerMiddleware(config = {}) {
    const logger = config.logger || createDefaultLogger();
    return (err, req, res, next) => {
        const errorLog = {
            requestId: req.requestId,
            error: {
                name: err.name,
                message: err.message,
                stack: err.stack,
            },
            request: {
                method: req.method,
                url: req.url,
                ip: req.ip,
                userAgent: req.get('User-Agent'),
            },
            user: req.user ? {
                id: req.user.id,
                email: req.user.email,
            } : undefined,
            timestamp: new Date().toISOString(),
        };
        logger.error('Application Error', errorLog);
        next(err);
    };
}
/**
 * Structured logger for development
 * More readable console output
 */
function loggerMiddlewareDev() {
    const logger = winston_1.default.createLogger({
        level: 'debug',
        format: winston_1.default.format.combine(winston_1.default.format.colorize(), winston_1.default.format.timestamp({ format: 'HH:mm:ss' }), winston_1.default.format.printf(({ timestamp, level, message, ...meta }) => {
            let log = `${timestamp} ${level}: ${message}`;
            if (Object.keys(meta).length > 0) {
                log += `\n${JSON.stringify(meta, null, 2)}`;
            }
            return log;
        })),
        transports: [
            new winston_1.default.transports.Console()
        ],
    });
    return loggerMiddleware({
        logger,
        level: 'debug',
        messageFormat: (req, res, responseTime) => `${req.method} ${req.url} ${res.statusCode} ${responseTime}ms`,
    });
}
/**
 * Production logger with structured JSON logging
 */
function loggerMiddlewareProduction() {
    const logger = winston_1.default.createLogger({
        level: 'info',
        format: winston_1.default.format.combine(winston_1.default.format.timestamp(), winston_1.default.format.errors({ stack: true }), winston_1.default.format.json()),
        transports: [
            new winston_1.default.transports.Console({
                format: winston_1.default.format.json()
            }),
            new winston_1.default.transports.File({
                filename: 'logs/access.log',
                format: winston_1.default.format.json()
            }),
        ],
    });
    return loggerMiddleware({
        logger,
        level: 'info',
        skip: (req, res) => {
            // Skip logging health checks and static assets
            return req.path === '/health' ||
                req.path === '/metrics' ||
                req.path.startsWith('/static/');
        },
    });
}
/**
 * Security-focused logger that logs sensitive operations
 */
function securityLoggerMiddleware() {
    const logger = winston_1.default.createLogger({
        level: 'info',
        format: winston_1.default.format.combine(winston_1.default.format.timestamp(), winston_1.default.format.json()),
        transports: [
            new winston_1.default.transports.File({
                filename: 'logs/security.log',
                format: winston_1.default.format.json()
            }),
        ],
    });
    return (req, res, next) => {
        // Only log security-relevant operations
        const securityPaths = ['/api/auth', '/api/admin', '/api/users'];
        const isSecurityOperation = securityPaths.some(path => req.path.startsWith(path));
        if (isSecurityOperation) {
            const securityLog = {
                requestId: req.requestId,
                method: req.method,
                path: req.path,
                ip: req.ip,
                userAgent: req.get('User-Agent'),
                user: req.user ? req.user.id : 'anonymous',
                timestamp: new Date().toISOString(),
            };
            logger.info('Security Operation', securityLog);
        }
        next();
    };
}
