
import { Router } from "express";
import { getMyOrders } from "../controllers/order.controller.js";
import { requireAuth, requireBuyer } from "../middleware/auth.middleware.js";

const router = Router();

router.get("/my-orders", requireAuth, requireBuyer, getMyOrders);

export default router;
