import { faker } from "@faker-js/faker";
import type { Product } from "@prisma/client";

export function createProductData(overrides: Partial<Omit<Product, 'id'>> = {}): Omit<Product, 'id'> {
  return {
    // Add your factory fields here using faker
    // Example: name: faker.person.fullName(),
    // Example: email: faker.internet.email(),
    ...overrides,
  };
}

export function createProducts(count: number = 10): Omit<Product, 'id'>[] {
  return Array.from({ length: count }, () => createProductData());
}
