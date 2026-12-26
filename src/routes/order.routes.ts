
import { Router } from "express";

import {
  getMyOrders,
  createOrder,
  getMyOrderById,
  cancelOrder,
  markOrderDelivered,
  getSellerOrders,
  getSellerStats,
  updateSellerOrderStatus,
} from "../controllers/order.controller.js";

import {
  requireAuth,
  requireSeller,
} from "../middleware/auth.middleware.js";

const router = Router();

router.use(requireAuth);

// Seller order management
router.get("/seller/stats", requireSeller, getSellerStats);
router.get("/seller/orders", requireSeller, getSellerOrders);

router.patch(
  "/seller/orders/:orderId/status",
  requireSeller,
  updateSellerOrderStatus,
);

// Buyer order management
router.get("/my-orders", getMyOrders);
router.post("/", createOrder);
router.get("/:orderId", getMyOrderById);
router.patch("/:orderId/cancel", cancelOrder);
router.patch("/:orderId/delivered", markOrderDelivered);

export default router;
