import { Router } from "express";
import { getManagerHandler } from "./manager.controller";

const router = Router();

router.get("/managers", getManagerHandler);

export default router;
