import { prisma } from "../../core/prisma/client";
import promiseWrapper from "../../lib/promise_wrapper";
import { toProductDTO } from "./product.mapper";

export const getAllProducts = async () => promiseWrapper(
  async (resolve) => {
    const result = await prisma.product.findMany();
    return resolve(
      result.map(toProductDTO)
    );
  }
);
