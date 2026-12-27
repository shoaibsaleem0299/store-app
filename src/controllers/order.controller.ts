import { BaseController } from "./base.controller";
import { OrderModel } from "@/models/order.model";
import type { Order } from "@/types/order.types";

export class OrderController extends BaseController<Order> {
  constructor(private orderModel: OrderModel) {
    super(orderModel);
  }

  async getForBuyer(buyerId: string, searchParams: URLSearchParams) {
    const page = Number(searchParams.get("page") ?? 1);
    const limit = Number(searchParams.get("limit") ?? 20);
    const { data, total } = await this.orderModel.findByBuyer(buyerId, page, limit);
    return this.success(data, { page, limit, total });
  }

  async getWithItems(id: string) {
    try {
      const data = await this.orderModel.findWithItems(id);
      return this.success(data);
    } catch (err: any) {
      return this.error(err.message || "Failed to get order details");
    }
  }


}
