import { Router } from "express";
import {
  getMyWishlist,
  addToWishlist,
  removeFromWishlist,
} from "../controllers/wishlist.controller.js";
import { requireAuth, requireBuyer } from "../middleware/auth.middleware.js";

const router = Router();

router.get("/", requireAuth, requireBuyer, getMyWishlist);
router.post("/:productId", requireAuth, requireBuyer, addToWishlist);
router.delete("/:productId", requireAuth, requireBuyer, removeFromWishlist);

export default router;