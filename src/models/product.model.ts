import { PrismaClient } from "@/generated/client";
import { BaseModel } from "./base.model";
import type { Product } from "@/types/product.types";

export class ProductModel extends BaseModel<Product> {
  constructor() {
    super("product");
  }

  override async findAll(filters: Record<string, any> = {}, page = 1, limit = 20) {
    const take = limit;
    const skip = (page - 1) * limit;
    const where = this.parseFilters(filters);

    const [data, total] = await Promise.all([
      this.prisma.product.findMany({
        where,
        skip,
        take,
        include: {
          variants: {
            where: { isActive: true },
            select: {
              price: true,
              promoPrice: true,
              stockQty: true,
            },
          },
          optionTypes: {
            include: {
              optionValues: {
                select: {
                  value: true,
                  swatchImage: true,
                },
              },
            },
          },
        },
      }),
      this.prisma.product.count({ where }),
    ]);

    const mapped = (data ?? []).map((p: any) => {
      const prices = p.variants?.map((v: any) => Number(v.promoPrice || v.price)) || [];
      const minPrice = prices.length ? Math.min(...prices) : 0;
      const maxPrice = prices.length ? Math.max(...prices) : 0;

      const colorType = p.optionTypes?.find((ot: any) => ot.name.toLowerCase() === "color");
      const colors = colorType ? colorType.optionValues.map((v: any) => v.value) : [];

      const totalStock = p.variants?.reduce((sum: number, v: any) => sum + (v.stockQty || 0), 0) || 0;

      return {
        ...p,
        price_range: { min: minPrice, max: maxPrice },
        colors,
        total_stock: totalStock,
      };
    });

    return { data: this.toSnakeCase(mapped) as any[], total };
  }

  async findWithVariants(id: string | number) {
    const data = await this.prisma.product.findUnique({
      where: { id: this.parseId(id) as bigint },
      include: {
        optionTypes: {
          include: {
            optionValues: { orderBy: { displayOrder: "asc" } },
          },
          orderBy: {
            displayOrder: "asc",
          },
        },
        variants: {
          where: { isActive: true },
          orderBy: { id: "asc" },
          include: {
            variantOptionValues: {
              select: {
                optionValueId: true,
              },
            },
          },
        },
      },
    });
    return this.toSnakeCase(data);
  }

  override async delete(id: string | number) {
    const productId = this.parseId(id) as bigint;

    await this.prisma.$transaction(async (tx) => {
      // Find all variants for this product
      const variants = await tx.variant.findMany({
        where: { productId },
        select: { id: true },
      });

      const variantIds = variants.map((v: any) => v.id);

      if (variantIds.length > 0) {
        // Delete cart items that reference these variants
        await tx.cartItem.deleteMany({
          where: { variantId: { in: variantIds } },
        });
      }

      // Now delete the product (which cascades to variants due to Prisma schema relations)
      await tx.product.delete({
        where: { id: productId },
      });
    });

    return true;
  }
}
