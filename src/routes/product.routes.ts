
import { Router } from "express";
import {
  getProducts,
  getProductById,
  createProduct,
} from "../controllers/product.controller.js";
import {
  requireAuth,
  requireSeller,
} from "../middleware/auth.middleware.js";

const router = Router();

// Public: View all approved products
router.get("/", getProducts);

// Public: View a single approved product
router.get("/:productId", getProductById);

// Approved seller: Submit a new product
router.post("/", requireAuth, requireSeller, createProduct);

export default router;