import { Request, Response } from "express";
import { ApiError } from "./api_error";
declare function ErrorHandler(err: ApiError, req: Request, res: Response): void;
export default ErrorHandler;
