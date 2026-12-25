
import { Router } from "express";
import {
  getProducts,
  getMyProducts,
  getProductById,
  createProduct,
  updateProduct,
  deleteProduct,
  toggleProductAvailability,
} from "../controllers/product.controller.js";
import {
  requireAuth,
  requireSeller,
} from "../middleware/auth.middleware.js";

const router = Router();

// Public: View all approved and active products
router.get("/", getProducts);

// Seller: View own products
router.get("/my-products", requireAuth, requireSeller, getMyProducts);

// Seller: Update own product
router.patch("/:productId", requireAuth, requireSeller, updateProduct);

// Seller: Delete own product
router.delete("/:productId", requireAuth, requireSeller, deleteProduct);

// Seller: Activate or deactivate approved product
router.patch(
  "/:productId/availability",
  requireAuth,
  requireSeller,
  toggleProductAvailability,
);

// Public: View a single approved product
router.get("/:productId", getProductById);

// Seller: Submit a new product
router.post("/", requireAuth, requireSeller, createProduct);

export default router;
