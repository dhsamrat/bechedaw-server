
import { Router } from "express";
import {
  getAdminStats,
  getAdminUsers,
  updateUserRole,
  updateUserBlockStatus,
  getPendingSellers,
  getAdminSellers,
  updateSellerStatus,
  getPendingProducts,
  getAdminProducts,
  updateProductStatus,
  getAdminOrders,
  updateAdminOrderStatus,
  getAdminTransactions,
  getAdminCategories,
  createAdminCategory,
  updateAdminCategory,
  deleteAdminCategory,
} from "../controllers/admin.controller.js";
import { requireAuth, requireAdmin } from "../middleware/auth.middleware.js";
import { getAdminAnalytics } from "../controllers/analytics.controller.js";

const router = Router();

router.use(requireAuth, requireAdmin);

router.get("/stats", getAdminStats);
router.get("/analytics", getAdminAnalytics);

router.get("/users", getAdminUsers);
router.patch("/users/:userId/role", updateUserRole);
router.patch("/users/:userId/block", updateUserBlockStatus);

router.get("/pending-sellers", getPendingSellers);
router.get("/sellers", getAdminSellers);
router.patch("/sellers/:sellerId/status", updateSellerStatus);

router.get("/pending-products", getPendingProducts);
router.get("/products", getAdminProducts);
router.patch("/products/:productId/status", updateProductStatus);

router.get("/orders", getAdminOrders);
router.patch("/orders/:orderId/status", updateAdminOrderStatus);

router.get("/transactions", getAdminTransactions);

router.get("/categories", getAdminCategories);
router.post("/categories", createAdminCategory);
router.patch("/categories/:categoryId", updateAdminCategory);
router.delete("/categories/:categoryId", deleteAdminCategory);

export default router;
