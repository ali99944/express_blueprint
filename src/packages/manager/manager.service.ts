import { prisma } from "../../core/prisma/client";
import promiseWrapper from "../../lib/promise_wrapper";
import { toManagerDTO } from "./manager.mapper";

export const getAllManagers = async () => promiseWrapper(
  async (resolve) => {
    const result = await prisma.manager.findMany();

    return resolve(
      result.map(toManagerDTO)
    );
  }
);
