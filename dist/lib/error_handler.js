"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const error_codes_1 = require("./error_codes");
function ErrorHandler(err, req, res) {
    // Default to 500 if no status code is set
    const status = err.status || 500;
    const response = {
        success: false,
        error: {
            message: err.message || "Internal server error",
            code: err.code || error_codes_1.ErrorCode.INTERNAL_SERVER_ERROR,
            ...(err.details && { details: err.details }), // Only include if present
        },
    };
    res.status(status).json(response);
}
exports.default = ErrorHandler;
