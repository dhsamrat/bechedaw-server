
import { toNodeHandler } from "better-auth/node";
import { auth } from "../config/auth.js";
import { Router } from "express";

const router = Router();

router.all("/{*any}", toNodeHandler(auth));

export default router;
