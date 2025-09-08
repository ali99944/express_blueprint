"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.getAllManagers = void 0;
const client_1 = require("../../core/prisma/client");
const promise_wrapper_1 = __importDefault(require("../../lib/promise_wrapper"));
const manager_mapper_1 = require("./manager.mapper");
const getAllManagers = async () => (0, promise_wrapper_1.default)(async (resolve) => {
    const result = await client_1.prisma.manager.findMany();
    return resolve(result.map(manager_mapper_1.toManagerDTO));
});
exports.getAllManagers = getAllManagers;
