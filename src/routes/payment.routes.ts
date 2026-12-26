import { Router } from "express";
import { createCheckoutSession } from "../controllers/payment.controller.js";
import { requireAuth } from "../middleware/auth.middleware.js";

const router = Router();

router.use(requireAuth);

router.post("/checkout", createCheckoutSession);

export default router;