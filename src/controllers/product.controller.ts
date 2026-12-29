import { BaseController } from "./base.controller";
import { ProductModel } from "@/models/product.model";
import type { Product } from "@/types/product.types";

export class ProductController extends BaseController<Product> {
  constructor(private productModel: ProductModel) {
    super(productModel);
  }

  async getWithVariants(id: string) {
    const data = await this.productModel.findWithVariants(id);
    return this.success(data);
  }
}
