
import { Router } from "express";
import {
  getPendingSellers,
  updateSellerStatus,
  getPendingProducts,
  updateProductStatus,
} from "../controllers/admin.controller.js";
import {
  requireAuth,
  requireAdmin,
} from "../middleware/auth.middleware.js";

const router = Router();

router.get(
  "/pending-products",
  requireAuth,
  requireAdmin,
  getPendingProducts,
);

router.patch(
  "/products/:productId/status",
  requireAuth,
  requireAdmin,
  updateProductStatus,
);

// Admin: View all pending seller applications
router.get(
  "/pending-sellers",
  requireAuth,
  requireAdmin,
  getPendingSellers,
);

// Admin: Approve or reject a seller
router.patch(
  "/sellers/:sellerId/status",
  requireAuth,
  requireAdmin,
  updateSellerStatus,
);

export default router;
