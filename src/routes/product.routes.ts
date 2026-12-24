
import { Router } from "express";
import {
  getProducts,
  createProduct,
} from "../controllers/product.controller.js";
import {
  requireAuth,
  requireSeller,
} from "../middleware/auth.middleware.js";

const router = Router();

// Public: View approved products
router.get("/", getProducts);

// Approved seller: Submit a new product
router.post("/", requireAuth, requireSeller, createProduct);

export default router;
