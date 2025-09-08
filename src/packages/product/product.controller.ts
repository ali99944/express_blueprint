import { Request, Response } from "express";
import * as productService from "./product.service";

export async function getProductHandler(req: Request, res: Response) {
  const data = await productService.getAllProducts();
  res.json({ data });
}
