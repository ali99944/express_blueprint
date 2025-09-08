import { type Product } from "@prisma/client";
import { createProducts, createProductData } from "./product.factory";
import { prisma } from "../../core/prisma/client";

export async function seedProducts(count: number = 10) {
  console.log(`🌱 Seeding ${count} products...`);
  
  const productsData = createProducts(count);
  
  const createdProducts = await prisma.product.createMany({
    data: productsData,
    skipDuplicates: true,
  });
  
  console.log(`✅ Created ${createdProducts.count} products`);
  return createdProducts;
}

// Individual seeder function for more control
export async function seedProduct(data?: Partial<Omit<Product, 'id'>>) {
  const productData = createProductData(data);
  
  const createdProduct = await prisma.product.create({
    data: productData,
  });
  
  console.log(`✅ Created product: ${createdProduct.id}`);
  return createdProduct;
}
