"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createProductData = createProductData;
exports.createProducts = createProducts;
function createProductData(overrides = {}) {
    return {
        // Add your factory fields here using faker
        // Example: name: faker.person.fullName(),
        // Example: email: faker.internet.email(),
        ...overrides,
    };
}
function createProducts(count = 10) {
    return Array.from({ length: count }, () => createProductData());
}
