import { Router } from "express";

import {
  createReview,
  getMyReviews,
  getOrderReview,
  getAllReviews,
  deleteReview,
  getProductReviews,
} from "../controllers/review.controller.js";

import {
  requireAuth,
  requireAdmin,
} from "../middleware/auth.middleware.js";

const router = Router();

// Public product reviews
router.get("/product/:productId", getProductReviews);

// All remaining review routes require authentication.
router.use(requireAuth);

// Buyer review routes
router.post("/", createReview);
router.get("/my-reviews", getMyReviews);
router.get("/order/:orderId", getOrderReview);

// Admin review management
router.get("/admin/all", requireAdmin, getAllReviews);
router.delete("/admin/:reviewId", requireAdmin, deleteReview);

export default router;