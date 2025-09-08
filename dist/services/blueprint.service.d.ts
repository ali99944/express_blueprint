/**
 * @file BlueprintService
 * @description A singleton service for loading, caching, and rendering communication blueprints.
 *              It handles HTML, plain text, and JSON blueprints with {{variable}} syntax,
 *              and supports a nested directory structure.
 */
export type BlueprintData = Record<string, string | number>;
/**
 * @class BlueprintService
 * @classdesc Manages all blueprint-related operations.
 *
 * @example
 * // Assuming a blueprint exists at 'src/core/blueprints/email/welcome_email.html'
 *
 * // In your main server file (e.g., index.ts)
 * const blueprintService = BlueprintService.getInstance();
 * await blueprintService.loadBlueprints(); // Loads all blueprints recursively on startup
 *
 * // In a route or another service
 * const html = blueprintService.render('email.welcome_email', { username: 'Alex' });
 * const notification = blueprintService.renderJson('push.general_alert', { title: 'New Login' });
 */
export declare class BlueprintService {
    private static instance;
    private cache;
    private readonly blueprintsDir;
    private constructor();
    static getInstance(): BlueprintService;
    /**
     * Clears the cache and recursively loads all blueprint files from the base blueprints directory.
     * This should be called once on application startup.
     * @returns {Promise<void>}
     */
    loadBlueprints(): Promise<void>;
    /**
     * Recursively traverses a directory, reading files and generating cache keys based on their path.
     * @private
     * @param {string} directory - The current directory to traverse.
     */
    private _loadFromDirectory;
    private getBlueprint;
    render(blueprintName: string, data: BlueprintData): string;
    renderJson<T>(blueprintName: string, data: BlueprintData): T;
}
