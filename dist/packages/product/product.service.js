"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.getAllProducts = void 0;
const client_1 = require("../../core/prisma/client");
const promise_wrapper_1 = __importDefault(require("../../lib/promise_wrapper"));
const product_mapper_1 = require("./product.mapper");
const getAllProducts = async () => (0, promise_wrapper_1.default)(async (resolve) => {
    const result = await client_1.prisma.product.findMany();
    return resolve(result.map(product_mapper_1.toProductDTO));
});
exports.getAllProducts = getAllProducts;
