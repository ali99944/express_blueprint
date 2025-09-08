import { ErrorCode } from "./error_codes";
import { StatusCode } from "./status_codes";
type ErrorCodeType = (typeof ErrorCode)[keyof typeof ErrorCode];
type StatusCodeType = (typeof StatusCode)[keyof typeof StatusCode];
declare class ApiError extends Error {
    code: ErrorCodeType;
    status: StatusCodeType;
    details: Array<string>;
    constructor(message: string, code?: ErrorCodeType, status?: StatusCodeType, details?: Array<string>);
}
declare class ValidationError extends ApiError {
    constructor(details?: never[]);
}
declare class AuthError extends ApiError {
    constructor(message?: string);
}
declare class DuplicationError extends ApiError {
    constructor(message?: string);
}
declare class BadRequestError extends ApiError {
    constructor(message?: string);
}
export { AuthError, ValidationError, DuplicationError, ApiError, BadRequestError };
