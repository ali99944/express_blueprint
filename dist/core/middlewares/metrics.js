"use strict";
// src/middlewares/observability/metricsMiddleware.ts
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.BusinessMetrics = void 0;
exports.metricsMiddleware = metricsMiddleware;
exports.createMetricsEndpoint = createMetricsEndpoint;
const prom_client_1 = __importDefault(require("prom-client"));
/**
 * Default metrics configuration
 */
const defaultConfig = {
    includeDefaultMetrics: true,
    defaultMetricsInterval: 10000, // 10 seconds
    normalizeStatusCode: true,
    pathNormalizer: (path) => {
        // Replace UUIDs and numeric IDs with placeholders
        return path
            .replace(/\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, '/:uuid')
            .replace(/\/\d+/g, '/:id');
    },
};
// Prometheus metrics instances
let httpRequestsTotal;
let httpRequestDuration;
let httpRequestsInProgress;
let httpResponseSize;
let activeConnections;
/**
 * Normalizes HTTP status codes for metrics
 */
function normalizeStatusCode(statusCode) {
    if (statusCode < 200)
        return '1xx';
    if (statusCode < 300)
        return '2xx';
    if (statusCode < 400)
        return '3xx';
    if (statusCode < 500)
        return '4xx';
    return '5xx';
}
/**
 * Initializes Prometheus metrics
 */
function initializeMetrics(registry, config) {
    // HTTP requests total counter
    httpRequestsTotal = new prom_client_1.default.Counter({
        name: 'http_requests_total',
        help: 'Total number of HTTP requests',
        labelNames: ['method', 'route', 'status_code'],
        registers: [registry],
    });
    // HTTP request duration histogram
    httpRequestDuration = new prom_client_1.default.Histogram({
        name: 'http_request_duration_seconds',
        help: 'Duration of HTTP requests in seconds',
        labelNames: ['method', 'route', 'status_code'],
        buckets: [0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5, 10],
        registers: [registry],
    });
    // HTTP requests currently in progress
    httpRequestsInProgress = new prom_client_1.default.Gauge({
        name: 'http_requests_in_progress',
        help: 'Number of HTTP requests currently being processed',
        labelNames: ['method'],
        registers: [registry],
    });
    // HTTP response size histogram
    httpResponseSize = new prom_client_1.default.Histogram({
        name: 'http_response_size_bytes',
        help: 'Size of HTTP responses in bytes',
        labelNames: ['method', 'route', 'status_code'],
        buckets: [100, 1000, 10000, 100000, 1000000],
        registers: [registry],
    });
    // Active connections gauge
    activeConnections = new prom_client_1.default.Gauge({
        name: 'http_active_connections',
        help: 'Number of active HTTP connections',
        registers: [registry],
    });
    // Application-specific metrics
    new prom_client_1.default.Gauge({
        name: 'app_info',
        help: 'Application information',
        labelNames: ['version', 'name'],
        registers: [registry],
    }).set({
        version: process.env.APP_VERSION || '1.0.0',
        name: process.env.APP_NAME || 'express-app'
    }, 1);
}
/**
 * Creates a metrics collection middleware using Prometheus
 *
 * This middleware collects various HTTP metrics including request count,
 * duration, response sizes, and active connections. Metrics are exposed
 * in Prometheus format and can be scraped by monitoring systems.
 *
 * @param config - Metrics configuration options
 * @returns Express middleware function
 *
 * @example
 * ```typescript
 * import { metricsMiddleware } from './middlewares';
 *
 * // Basic metrics collection
 * app.use(metricsMiddleware());
 *
 * // Expose metrics endpoint
 * app.get('/metrics', async (req, res) => {
 *   res.set('Content-Type', client.register.contentType);
 *   const metrics = await client.register.metrics();
 *   res.send(metrics);
 * });
 *
 * // Custom configuration
 * app.use(metricsMiddleware({
 *   defaultLabels: { service: 'api', environment: 'production' },
 *   skip: (req) => req.path === '/health'
 * }));
 * ```
 */
function metricsMiddleware(config = {}) {
    const finalConfig = { ...defaultConfig, ...config };
    const registry = finalConfig.registry || prom_client_1.default.register;
    // Set default labels if provided
    if (finalConfig.defaultLabels) {
        registry.setDefaultLabels(finalConfig.defaultLabels);
    }
    // Enable default metrics collection
    if (finalConfig.includeDefaultMetrics) {
        prom_client_1.default.collectDefaultMetrics({
            register: registry,
            timeout: finalConfig.defaultMetricsInterval,
        });
    }
    // Initialize custom metrics
    initializeMetrics(registry, finalConfig);
    return (req, res, next) => {
        // Skip metrics collection if configured
        if (finalConfig.skip && finalConfig.skip(req)) {
            return next();
        }
        const startTime = Date.now();
        const method = req.method;
        const route = finalConfig.pathNormalizer ? finalConfig.pathNormalizer(req.route?.path || req.path) : req.path;
        // Increment in-progress requests
        httpRequestsInProgress.inc({ method });
        // Hook into response finish event
        res.on('finish', () => {
            const endTime = Date.now();
            const duration = (endTime - startTime) / 1000; // Convert to seconds
            const statusCode = finalConfig.normalizeStatusCode ?
                normalizeStatusCode(res.statusCode) :
                res.statusCode.toString();
            // Decrement in-progress requests
            httpRequestsInProgress.dec({ method });
            // Record metrics
            httpRequestsTotal.inc({ method, route, status_code: statusCode });
            httpRequestDuration.observe({ method, route, status_code: statusCode }, duration);
            // Record response size if available
            const contentLength = res.get('Content-Length');
            if (contentLength) {
                httpResponseSize.observe({ method, route, status_code: statusCode }, parseInt(contentLength, 10));
            }
        });
        // Handle connection close (for tracking active connections)
        req.on('close', () => {
            httpRequestsInProgress.dec({ method });
        });
        next();
    };
}
/**
 * Express endpoint to expose Prometheus metrics
 * Call this to create a /metrics endpoint
 */
function createMetricsEndpoint() {
    return async (req, res) => {
        try {
            res.set('Content-Type', prom_client_1.default.register.contentType);
            const metrics = await prom_client_1.default.register.metrics();
            res.send(metrics);
        }
        catch (error) {
            res.status(500).json({ error: 'Failed to collect metrics' });
        }
    };
}
/**
 * Custom business metrics collector
 * For tracking application-specific metrics
 */
class BusinessMetrics {
    static instance;
    registry;
    // Business-specific metrics
    userRegistrations;
    userLogins;
    ordersCreated;
    paymentProcessed;
    errorsByType;
    cacheHitRate;
    queueLength;
    constructor(registry = prom_client_1.default.register) {
        this.registry = registry;
        this.initializeMetrics();
    }
    static getInstance(registry) {
        if (!BusinessMetrics.instance) {
            BusinessMetrics.instance = new BusinessMetrics(registry);
        }
        return BusinessMetrics.instance;
    }
    initializeMetrics() {
        this.userRegistrations = new prom_client_1.default.Counter({
            name: 'user_registrations_total',
            help: 'Total number of user registrations',
            labelNames: ['source', 'type'],
            registers: [this.registry],
        });
        this.userLogins = new prom_client_1.default.Counter({
            name: 'user_logins_total',
            help: 'Total number of user logins',
            labelNames: ['method', 'success'],
            registers: [this.registry],
        });
        this.ordersCreated = new prom_client_1.default.Counter({
            name: 'orders_created_total',
            help: 'Total number of orders created',
            labelNames: ['product_type', 'payment_method'],
            registers: [this.registry],
        });
        this.paymentProcessed = new prom_client_1.default.Counter({
            name: 'payments_processed_total',
            help: 'Total number of payments processed',
            labelNames: ['provider', 'status', 'currency'],
            registers: [this.registry],
        });
        this.errorsByType = new prom_client_1.default.Counter({
            name: 'errors_total',
            help: 'Total number of errors by type',
            labelNames: ['type', 'code'],
            registers: [this.registry],
        });
        this.cacheHitRate = new prom_client_1.default.Histogram({
            name: 'cache_hit_rate',
            help: 'Cache hit rate',
            labelNames: ['cache_name'],
            buckets: [0.1, 0.3, 0.5, 0.7, 0.9, 1],
            registers: [this.registry],
        });
        this.queueLength = new prom_client_1.default.Gauge({
            name: 'queue_length',
            help: 'Current length of the queue',
            labelNames: ['queue_name'],
            registers: [this.registry],
        });
    }
}
exports.BusinessMetrics = BusinessMetrics;
