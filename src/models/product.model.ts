
import type { ObjectId } from "mongodb";

export interface Product {
  _id?: ObjectId;

  name: string;
  price: number;
  oldPrice: number;

  category: string;
  condition: string;
  location: string;

  image: string;
  description: string;

  sellerId: string;

  status: "pending" | "approved" | "rejected";
  isActive: boolean;

  createdAt: Date;
  updatedAt: Date;
}
