import type { Product } from "@prisma/client";
import type { ProductDTO } from "./product.dto";

// Transform DB result to DTO
export function toProductDTO(entity: Product): ProductDTO {
  return entity;
}
