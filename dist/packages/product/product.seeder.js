"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.seedProducts = seedProducts;
exports.seedProduct = seedProduct;
const product_factory_1 = require("./product.factory");
const client_1 = require("../../core/prisma/client");
async function seedProducts(count = 10) {
    console.log(`🌱 Seeding ${count} products...`);
    const productsData = (0, product_factory_1.createProducts)(count);
    const createdProducts = await client_1.prisma.product.createMany({
        data: productsData,
        skipDuplicates: true,
    });
    console.log(`✅ Created ${createdProducts.count} products`);
    return createdProducts;
}
// Individual seeder function for more control
async function seedProduct(data) {
    const productData = (0, product_factory_1.createProductData)(data);
    const createdProduct = await client_1.prisma.product.create({
        data: productData,
    });
    console.log(`✅ Created product: ${createdProduct.id}`);
    return createdProduct;
}
