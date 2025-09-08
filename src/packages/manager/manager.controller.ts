import { Request, Response } from "express";
import * as managerService from "./manager.service";

export async function getManagerHandler(req: Request, res: Response) {
  const data = await managerService.getAllManagers();
  res.json({ data });
}
