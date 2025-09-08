import { Router } from "express";
import { getProductHandler } from "./product.controller";

const router = Router();

router.get("/products", getProductHandler);

export default router;
