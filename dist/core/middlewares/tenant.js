"use strict";
/**
 * @file Tenant isolation middleware
 * Ensures that users can only access resources within their tenant.
 * Must be used after both userContextMiddleware and tenantMiddleware.
 *
 * Tenants are isolated scopes of resources, e.g. users, teams, or customers.
 * Tenants can have their own custom settings, roles, and permissions.
 * Tenants are identified by a unique ID, which is stored in the database.
 * Tenants can be resolved from the subdomain, an HTTP header, or a JWT token.
 *
 * @module core/middlewares/tenant
 * @author Joe Standring
 * @see https://github.com/standringjoseph/express-scaffolder/blob/master/docs/tenant_isolation.md
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.InMemoryTenantProvider = exports.requireTenantMatch = exports.tenantMiddleware = void 0;
/**
 * Built-in tenant resolvers
 */
const tenantResolvers = {
    subdomain: (options) => async (req) => {
        const host = req.get('host');
        if (!host)
            return null;
        const pattern = options.domainPattern || /^([^.]+)\./;
        const match = host.match(pattern);
        return match ? match[1] : null;
    },
    header: (options) => async (req) => {
        const headerName = options.headerName || 'x-tenant-id';
        return req.get(headerName) || null;
    },
    jwt: (options) => async (req) => {
        const authReq = req;
        return authReq.user?.tenantId || null;
    },
    path: (options) => async (req) => {
        const pattern = options.pathPattern || '/tenant/:tenantId';
        const regex = new RegExp(pattern.replace(':tenantId', '([^/]+)'));
        const match = req.path.match(regex);
        return match ? match[1] : null;
    },
    query: (options) => async (req) => {
        const paramName = options.queryParam || 'tenant';
        return req.query[paramName] || null;
    },
    custom: (options) => options.customResolver || (async () => null)
};
/**
 * Tenant Context Middleware
 *
 * Resolves and validates tenant information for multi-tenant applications.
 * Supports multiple tenant resolution strategies and caching.
 *
 * @param options - Configuration options
 * @returns Express middleware function
 *
 * @example
 * ```typescript
 * import { tenantMiddleware } from './middlewares/auth/tenantMiddleware';
 *
 * app.use(tenantMiddleware({
 *   strategy: 'subdomain',
 *   tenantProvider: {
 *     getTenant: async (id) => await db.tenant.findUnique({ where: { id } })
 *   },
 *   logger: winston.createLogger(...),
 *   required: true,
 *   skipPaths: ['/health', '/metrics']
 * }));
 * ```
 */
const tenantMiddleware = (options) => {
    const { strategy, tenantProvider, logger, defaultTenant, required = false, skipPaths = [], onError } = options;
    const resolver = tenantResolvers[strategy](options);
    return async (req, res, next) => {
        try {
            // Skip tenant resolution for specified paths
            if (skipPaths.includes(req.path)) {
                return next();
            }
            // Resolve tenant ID using the configured strategy
            let tenantId = await resolver(req);
            // Use default tenant if none found and configured
            if (!tenantId && defaultTenant) {
                tenantId = defaultTenant;
                logger?.debug('Using default tenant', { defaultTenant, path: req.path });
            }
            // Handle missing tenant ID
            if (!tenantId) {
                if (required) {
                    logger?.warn('Tenant ID required but not found', {
                        strategy,
                        path: req.path,
                        headers: req.headers,
                        query: req.query
                    });
                    res.status(400).json({
                        error: 'Tenant required',
                        code: 'MISSING_TENANT_ID',
                        message: 'Tenant identification is required for this request'
                    });
                    return;
                }
                else {
                    // Continue without tenant context if not required
                    return next();
                }
            }
            // Try to get tenant from cache first (if caching is supported)
            let tenant = null;
            if (tenantProvider.getCachedTenant) {
                tenant = await tenantProvider.getCachedTenant(tenantId);
                if (tenant) {
                    logger?.debug('Tenant found in cache', { tenantId, tenantName: tenant.name });
                }
            }
            // If not in cache, fetch from main provider
            if (!tenant) {
                tenant = await tenantProvider.getTenant(tenantId);
                if (tenant && tenantProvider.cacheTenant) {
                    // Cache the tenant for future requests
                    await tenantProvider.cacheTenant(tenantId, tenant);
                    logger?.debug('Tenant cached', { tenantId, tenantName: tenant.name });
                }
            }
            // Handle tenant not found
            if (!tenant) {
                logger?.warn('Tenant not found', { tenantId, strategy, path: req.path });
                res.status(404).json({
                    error: 'Tenant not found',
                    code: 'INVALID_TENANT',
                    message: `Tenant '${tenantId}' does not exist or is not accessible`
                });
                return;
            }
            // Validate tenant status
            if (tenant.status !== 'active') {
                logger?.warn('Inactive tenant access attempt', {
                    tenantId,
                    status: tenant.status,
                    path: req.path
                });
                let message = 'Tenant is not available';
                if (tenant.status === 'suspended') {
                    message = 'Tenant account has been suspended';
                }
                else if (tenant.status === 'inactive') {
                    message = 'Tenant account is inactive';
                }
                res.status(403).json({
                    error: 'Tenant unavailable',
                    code: `TENANT_${tenant.status.toUpperCase()}`,
                    message
                });
                return;
            }
            // Attach tenant context to request
            req.tenant = tenant;
            logger?.debug('Tenant context established', {
                tenantId: tenant.id,
                tenantName: tenant.name,
                strategy,
                path: req.path
            });
            next();
        }
        catch (error) {
            const err = error;
            logger?.error('Tenant middleware error', {
                error: err.message,
                stack: err.stack,
                strategy,
                path: req.path
            });
            if (onError) {
                return onError(err, req, res);
            }
            res.status(500).json({
                error: 'Tenant resolution failed',
                code: 'TENANT_RESOLUTION_ERROR',
                message: 'Unable to resolve tenant context'
            });
        }
    };
};
exports.tenantMiddleware = tenantMiddleware;
/**
 * Tenant isolation middleware
 *
 * Ensures that users can only access resources within their tenant.
 * Must be used after both userContextMiddleware and tenantMiddleware.
 *
 * @param options - Configuration options
 * @returns Express middleware function
 */
const requireTenantMatch = (options = {}) => {
    return (req, res, next) => {
        const { logger } = options;
        if (!req.user) {
            logger?.error('Tenant match check attempted without user context');
            res.status(401).json({
                error: 'Authentication required',
                code: 'NO_USER_CONTEXT',
                message: 'User context not found'
            });
            return;
        }
        if (!req.tenant) {
            logger?.error('Tenant match check attempted without tenant context');
            res.status(400).json({
                error: 'Tenant required',
                code: 'NO_TENANT_CONTEXT',
                message: 'Tenant context not found'
            });
            return;
        }
        // Check if user belongs to the resolved tenant
        if (req.user.tenantId && req.user.tenantId !== req.tenant.id) {
            logger?.warn('Tenant isolation violation', {
                userId: req.user.id,
                userTenant: req.user.tenantId,
                requestTenant: req.tenant.id,
                path: req.path
            });
            res.status(403).json({
                error: 'Access denied',
                code: 'TENANT_ISOLATION_VIOLATION',
                message: 'You do not have access to resources in this tenant'
            });
            return;
        }
        logger?.debug('Tenant isolation check passed', {
            userId: req.user.id,
            tenantId: req.tenant.id,
            path: req.path
        });
        next();
    };
};
exports.requireTenantMatch = requireTenantMatch;
/**
 * Simple in-memory tenant provider implementation
 * Use this for development or as a reference for custom implementations
 */
class InMemoryTenantProvider {
    tenants = new Map();
    cache = new Map();
    cacheTimeout;
    constructor(tenants = [], cacheTimeoutMs = 300000) {
        this.cacheTimeout = cacheTimeoutMs;
        tenants.forEach(tenant => this.tenants.set(tenant.id, tenant));
    }
    async getTenant(tenantId) {
        return this.tenants.get(tenantId) || null;
    }
    async cacheTenant(tenantId, tenant) {
        this.cache.set(tenantId, {
            tenant,
            expiry: Date.now() + this.cacheTimeout
        });
    }
    async getCachedTenant(tenantId) {
        const cached = this.cache.get(tenantId);
        if (!cached)
            return null;
        if (Date.now() > cached.expiry) {
            this.cache.delete(tenantId);
            return null;
        }
        return cached.tenant;
    }
    addTenant(tenant) {
        this.tenants.set(tenant.id, tenant);
    }
    removeTenant(tenantId) {
        this.tenants.delete(tenantId);
        this.cache.delete(tenantId);
    }
}
exports.InMemoryTenantProvider = InMemoryTenantProvider;
