import { Router } from "express";
import {
  getMyOrders,
  createOrder,
  getMyOrderById,
  cancelOrder,
  markOrderDelivered,
} from "../controllers/order.controller.js";
import { requireAuth } from "../middleware/auth.middleware.js";

const router = Router();

router.use(requireAuth);

router.get("/my-orders", getMyOrders);
router.post("/", createOrder);
router.get("/:orderId", getMyOrderById);
router.patch("/:orderId/cancel", cancelOrder);
router.patch("/:orderId/delivered", markOrderDelivered);

export default router;