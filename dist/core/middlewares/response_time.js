"use strict";
// src/middlewares/observability/responseTimeMiddleware.ts
Object.defineProperty(exports, "__esModule", { value: true });
exports.responseTimeMiddleware = responseTimeMiddleware;
exports.categorizedResponseTimeMiddleware = categorizedResponseTimeMiddleware;
exports.loggingResponseTimeMiddleware = loggingResponseTimeMiddleware;
exports.statisticalResponseTimeMiddleware = statisticalResponseTimeMiddleware;
exports.detailedResponseTimeMiddleware = detailedResponseTimeMiddleware;
exports.alertingResponseTimeMiddleware = alertingResponseTimeMiddleware;
exports.simpleResponseTimeMiddleware = simpleResponseTimeMiddleware;
exports.getResponseTime = getResponseTime;
exports.getTimingBreakdown = getTimingBreakdown;
/**
 * Default response time configuration
 */
const defaultConfig = {
    headerName: 'X-Response-Time',
    setHeader: true,
    unit: 'ms',
    digits: 2,
    suffix: true,
    storeInRequest: true,
    requestProperty: 'responseTime',
};
/**
 * Converts time from milliseconds to specified unit
 */
function convertTime(timeMs, unit, digits) {
    switch (unit) {
        case 'seconds':
            return Number((timeMs / 1000).toFixed(digits));
        case 'microseconds':
            return Number((timeMs * 1000).toFixed(digits));
        case 'ms':
        default:
            return Number(timeMs.toFixed(digits));
    }
}
/**
 * Formats time value with optional suffix
 */
function formatTime(time, unit, suffix) {
    if (!suffix)
        return time.toString();
    switch (unit) {
        case 'seconds':
            return `${time}s`;
        case 'microseconds':
            return `${time}μs`;
        case 'ms':
        default:
            return `${time}ms`;
    }
}
/**
 * Creates a response time middleware
 *
 * This middleware measures the time taken to process each HTTP request
 * and can expose this information via headers, callbacks, or request properties.
 * Useful for performance monitoring and optimization.
 *
 * @param config - Response time configuration options
 * @returns Express middleware function
 *
 * @example
 * ```typescript
 * import { responseTimeMiddleware } from './middlewares';
 *
 * // Basic usage - adds X-Response-Time header
 * app.use(responseTimeMiddleware());
 *
 * // Custom configuration
 * app.use(responseTimeMiddleware({
 *   unit: 'seconds',
 *   digits: 3,
 *   callback: (req, res, time) => {
 *     console.log(`${req.method} ${req.path} took ${time}s`);
 *   }
 * }));
 *
 * // Store in request object for later use
 * app.use(responseTimeMiddleware({
 *   storeInRequest: true,
 *   setHeader: false
 * }));
 *
 * app.get('/api/data', (req, res) => {
 *   // Access response time in route handler
 *   console.log('Current response time:', req.responseTime);
 *   res.json({ data: 'example' });
 * });
 * ```
 */
function responseTimeMiddleware(config = {}) {
    const finalConfig = { ...defaultConfig, ...config };
    return (req, res, next) => {
        // Skip if configured
        if (finalConfig.skip && finalConfig.skip(req, res)) {
            return next();
        }
        const startTime = process.hrtime.bigint();
        // Hook into response finish event
        const onFinish = () => {
            const endTime = process.hrtime.bigint();
            const diffNs = endTime - startTime;
            const timeMs = Number(diffNs) / 1000000; // Convert nanoseconds to milliseconds
            const convertedTime = convertTime(timeMs, finalConfig.unit, finalConfig.digits);
            const formattedTime = formatTime(convertedTime, finalConfig.unit, finalConfig.suffix);
            // Set response header if configured
            if (finalConfig.setHeader && finalConfig.headerName) {
                res.set(finalConfig.headerName, formattedTime);
            }
            // Store in request object if configured
            if (finalConfig.storeInRequest && finalConfig.requestProperty) {
                req[finalConfig.requestProperty] = convertedTime;
            }
            // Call callback if provided
            if (finalConfig.callback) {
                finalConfig.callback(req, res, convertedTime);
            }
            // Clean up listeners
            res.removeListener('finish', onFinish);
            res.removeListener('close', onClose);
        };
        const onClose = () => {
            // Handle cases where response is closed without finish event
            const endTime = process.hrtime.bigint();
            const diffNs = endTime - startTime;
            const timeMs = Number(diffNs) / 1000000;
            const convertedTime = convertTime(timeMs, finalConfig.unit, finalConfig.digits);
            if (finalConfig.storeInRequest && finalConfig.requestProperty) {
                req[finalConfig.requestProperty] = convertedTime;
            }
            if (finalConfig.callback) {
                finalConfig.callback(req, res, convertedTime);
            }
            res.removeListener('finish', onFinish);
            res.removeListener('close', onClose);
        };
        res.on('finish', onFinish);
        res.on('close', onClose);
        next();
    };
}
/**
 * Response time middleware with performance categorization
 * Categorizes requests as fast, normal, slow, or very slow
 */
function categorizedResponseTimeMiddleware(config = {}) {
    const thresholds = {
        fast: 100,
        normal: 500,
        slow: 2000,
        ...config.thresholds
    };
    const baseConfig = { ...config };
    delete baseConfig.thresholds;
    return responseTimeMiddleware({
        ...baseConfig,
        callback: (req, res, time) => {
            let category;
            if (time < thresholds.fast) {
                category = 'fast';
            }
            else if (time < thresholds.normal) {
                category = 'normal';
            }
            else if (time < thresholds.slow) {
                category = 'slow';
            }
            else {
                category = 'very-slow';
            }
            // Set category header
            res.set('X-Response-Category', category);
            // Call custom callback if provided
            if (config.callback) {
                config.callback(req, res, time, category);
            }
        }
    });
}
/**
 * Response time middleware with logging integration
 */
function loggingResponseTimeMiddleware(logger, config = {}) {
    return responseTimeMiddleware({
        ...config,
        callback: (req, res, time) => {
            const logLevel = time > 1000 ? 'warn' : time > 500 ? 'info' : 'debug';
            const message = `${req.method} ${req.path} - ${time}ms`;
            const logData = {
                method: req.method,
                path: req.path,
                statusCode: res.statusCode,
                responseTime: time,
                requestId: req.requestId,
                userAgent: req.get('User-Agent'),
                ip: req.ip,
            };
            if (logger) {
                logger[logLevel](message, logData);
            }
            else {
                console.log(`[${logLevel.toUpperCase()}] ${message}`, logData);
            }
            // Call original callback if provided
            if (config.callback) {
                config.callback(req, res, time);
            }
        }
    });
}
/**
 * Response time middleware with statistical tracking
 * Maintains running statistics of response times
 */
function statisticalResponseTimeMiddleware(config = {}) {
    const windowSize = config.windowSize || 1000;
    const reportInterval = config.reportInterval || 60000; // 1 minute
    const logger = config.logger;
    let responseTimes = [];
    let requestCount = 0;
    let lastReportTime = Date.now();
    const calculateStats = () => {
        if (responseTimes.length === 0)
            return null;
        const sorted = [...responseTimes].sort((a, b) => a - b);
        const sum = sorted.reduce((a, b) => a + b, 0);
        return {
            count: sorted.length,
            min: sorted[0],
            max: sorted[sorted.length - 1],
            mean: sum / sorted.length,
            median: sorted[Math.floor(sorted.length / 2)],
            p95: sorted[Math.floor(sorted.length * 0.95)],
            p99: sorted[Math.floor(sorted.length * 0.99)],
        };
    };
    const reportStats = () => {
        const stats = calculateStats();
        if (stats && logger) {
            logger.info('Response Time Statistics', {
                window: `${windowSize} requests`,
                ...stats,
                timestamp: new Date().toISOString(),
            });
        }
    };
    // Set up periodic reporting
    const reportTimer = setInterval(reportStats, reportInterval);
    const baseConfig = { ...config };
    delete baseConfig.windowSize;
    delete baseConfig.reportInterval;
    delete baseConfig.logger;
    return responseTimeMiddleware({
        ...baseConfig,
        callback: (req, res, time) => {
            requestCount++;
            responseTimes.push(time);
            // Maintain sliding window
            if (responseTimes.length > windowSize) {
                responseTimes.shift();
            }
            // Periodic reporting
            const now = Date.now();
            if (now - lastReportTime >= reportInterval) {
                reportStats();
                lastReportTime = now;
            }
            // Call original callback if provided
            if (config.callback) {
                config.callback(req, res, time);
            }
        }
    });
}
/**
 * Response time middleware for development with detailed timing
 * Shows timing breakdown for different parts of the request
 */
function detailedResponseTimeMiddleware() {
    return (req, res, next) => {
        const timings = {
            start: process.hrtime.bigint(),
            middleware: null,
            handler: null,
            finish: null,
        };
        // Store timing info in request
        req.timings = timings;
        // Mark middleware completion
        const originalNext = next;
        const timedNext = (error) => {
            timings.middleware = process.hrtime.bigint();
            originalNext(error);
        };
        // Hook into response events
        const originalSend = res.send;
        res.send = function (body) {
            timings.handler = process.hrtime.bigint();
            return originalSend.call(this, body);
        };
        res.on('finish', () => {
            timings.finish = process.hrtime.bigint();
            const middlewareTime = Number(timings.middleware - timings.start) / 1000000;
            const handlerTime = Number(timings.handler - timings.middleware) / 1000000;
            const finishTime = Number(timings.finish - timings.handler) / 1000000;
            const totalTime = Number(timings.finish - timings.start) / 1000000;
            const breakdown = {
                middleware: `${middlewareTime.toFixed(2)}ms`,
                handler: `${handlerTime.toFixed(2)}ms`,
                finish: `${finishTime.toFixed(2)}ms`,
                total: `${totalTime.toFixed(2)}ms`,
            };
            res.set('X-Response-Time-Breakdown', JSON.stringify(breakdown));
            console.log(`[TIMING] ${req.method} ${req.path}:`, breakdown);
        });
        timedNext();
    };
}
/**
 * Response time middleware with slow request alerting
 */
function alertingResponseTimeMiddleware(config = {}) {
    const slowThreshold = config.slowThreshold || 1000; // 1 second
    const verySlowThreshold = config.verySlowThreshold || 5000; // 5 seconds
    const baseConfig = { ...config };
    delete baseConfig.slowThreshold;
    delete baseConfig.verySlowThreshold;
    delete baseConfig.alertCallback;
    return responseTimeMiddleware({
        ...baseConfig,
        callback: (req, res, time) => {
            if (time >= verySlowThreshold) {
                // Critical slow request
                if (config.alertCallback) {
                    config.alertCallback(req, res, time, 'critical');
                }
                else {
                    console.error(`[CRITICAL SLOW REQUEST] ${req.method} ${req.path} took ${time}ms`, {
                        requestId: req.requestId,
                        userAgent: req.get('User-Agent'),
                        ip: req.ip,
                    });
                }
            }
            else if (time >= slowThreshold) {
                // Regular slow request
                if (config.alertCallback) {
                    config.alertCallback(req, res, time, 'slow');
                }
                else {
                    console.warn(`[SLOW REQUEST] ${req.method} ${req.path} took ${time}ms`, {
                        requestId: req.requestId,
                    });
                }
            }
            // Call original callback if provided
            if (config.callback) {
                config.callback(req, res, time);
            }
        }
    });
}
/**
 * Simple response time middleware for production
 * Minimal overhead with basic timing
 */
function simpleResponseTimeMiddleware() {
    return responseTimeMiddleware({
        setHeader: true,
        headerName: 'X-Response-Time',
        unit: 'ms',
        digits: 0,
        suffix: false,
        storeInRequest: false,
        skip: (req) => {
            // Skip for health checks and static assets
            return req.path === '/health' ||
                req.path === '/metrics' ||
                req.path.startsWith('/static/');
        }
    });
}
/**
 * Utility function to get response time from request object
 */
function getResponseTime(req, property = 'responseTime') {
    return req[property];
}
/**
 * Utility function to get timing breakdown from request object
 */
function getTimingBreakdown(req) {
    return req.timings;
}
