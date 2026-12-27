import { PrismaClient } from "@/generated/client";
import { BaseModel } from "./base.model";
import type { Order } from "@/types/order.types";

export class OrderModel extends BaseModel<Order> {
  constructor() {
    super("order");
  }

  async findByBuyer(buyerId: string, page = 1, limit = 20) {
    return this.findAll({ buyer_id: buyerId }, page, limit);
  }

  async findWithItems(id: string | number) {
    const data = await this.prisma.order.findUnique({
      where: { id: this.parseId(id) as string },
      include: {
        orderItems: {
          include: {
            variant: {
              select: {
                skuCode: true,
                imageUrl: true,
                product: {
                  select: {
                    name: true,
                  },
                },
                variantOptionValues: {
                  include: {
                    optionValue: {
                      include: {
                        optionType: true,
                      },
                    },
                  },
                },
              },
            },
          },
        },
      },
    });

    const snake = this.toSnakeCase(data);
    if (snake && snake.order_items) {
      snake.order_items = snake.order_items.map((item: any) => {
        if (item.variant) {
          item.variants = item.variant;
          delete item.variant;
        }
        return item;
      });
    }

    return snake;
  }

  override async delete(id: string | number) {
    const currentOrder = await this.prisma.order.findUnique({
      where: { id: this.parseId(id) as string },
      include: { orderItems: true }
    });
    
    if (currentOrder && currentOrder.status !== "cancelled") {
      for (const item of currentOrder.orderItems) {
        await this.prisma.variant.update({
          where: { id: item.variantId },
          data: { stockQty: { increment: item.quantity } }
        });
      }
    }
    return super.delete(id);
  }
}
