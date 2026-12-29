import type { Prisma } from "@/generated/client";
import { HttpError } from "@/lib/httpError";
import type { ProductInput } from "@/lib/productSchema";
import { generateSku } from "@/utils/generateSku";

// Every function here must run inside a transaction.
// Rows are written in bulk: one request per row is too slow to finish in time.

type Tx = Prisma.TransactionClient;
type Incoming = ProductInput["variants"][number];

const valueKey = (option: string, value: string) => JSON.stringify([option, value]);

function makeSku(productName: string, options: Record<string, string>) {
  const base = generateSku(productName, options).replace(/-+$/, "").slice(0, 55);
  return `${base}-${crypto.randomUUID().slice(0, 6).toUpperCase()}`;
}

async function assertCategory(tx: Tx, categoryId: number) {
  const found = await tx.category.findUnique({ where: { id: BigInt(categoryId) }, select: { id: true } });
  if (!found) throw new HttpError("That category no longer exists. Choose another.");
}

async function assertSkusFree(tx: Tx, skus: string[], ownProductId?: bigint) {
  const clash = await tx.variant.findFirst({
    where: { skuCode: { in: skus }, ...(ownProductId !== undefined && { productId: { not: ownProductId } }) },
    select: { skuCode: true },
  });
  if (clash) throw new HttpError(`Item code "${clash.skuCode}" is already used by another product`, 409);
}

function productData({ product }: ProductInput) {
  return {
    name: product.name,
    description: product.description || null,
    brand: product.brand || null,
    categoryId: BigInt(product.category_id),
    baseImages: product.base_images,
  };
}

/** Makes the stored options match the form, keeping rows that did not change. */
async function saveOptions(tx: Tx, productId: bigint, wanted: ProductInput["optionTypes"]) {
  const existing = await tx.optionType.findMany({ where: { productId }, include: { optionValues: true } });

  const names = wanted.map((o) => o.name);
  const dropped = existing.filter((t) => !names.includes(t.name)).map((t) => t.id);
  if (dropped.length) await tx.optionType.deleteMany({ where: { id: { in: dropped } } });

  const typeIds = new Map(existing.filter((t) => names.includes(t.name)).map((t) => [t.name, t.id]));
  const newTypes = wanted.flatMap((o, i) => (typeIds.has(o.name) ? [] : [{ productId, name: o.name, displayOrder: i }]));
  if (newTypes.length) {
    const rows = await tx.optionType.createManyAndReturn({ data: newTypes, select: { id: true, name: true } });
    rows.forEach((row) => typeIds.set(row.name, row.id));
  }

  const valueIds = new Map<string, bigint>();
  const newValues: { optionTypeId: bigint; value: string; displayOrder: number }[] = [];
  const staleValues: bigint[] = [];

  for (const [index, option] of wanted.entries()) {
    const typeId = typeIds.get(option.name)!;
    const stored = existing.find((t) => t.id === typeId);
    if (stored && stored.displayOrder !== index) {
      await tx.optionType.update({ where: { id: typeId }, data: { displayOrder: index } });
    }
    for (const row of stored?.optionValues ?? []) {
      if (!option.values.includes(row.value)) staleValues.push(row.id);
    }
    for (const [order, value] of option.values.entries()) {
      const row = stored?.optionValues.find((v) => v.value === value);
      if (!row) {
        newValues.push({ optionTypeId: typeId, value, displayOrder: order });
        continue;
      }
      valueIds.set(valueKey(option.name, value), row.id);
      if (row.displayOrder !== order) {
        await tx.optionValue.update({ where: { id: row.id }, data: { displayOrder: order } });
      }
    }
  }

  if (staleValues.length) await tx.optionValue.deleteMany({ where: { id: { in: staleValues } } });
  if (newValues.length) {
    const rows = await tx.optionValue.createManyAndReturn({
      data: newValues,
      select: { id: true, value: true, optionTypeId: true },
    });
    const nameOf = new Map([...typeIds].map(([name, id]) => [id, name]));
    rows.forEach((row) => valueIds.set(valueKey(nameOf.get(row.optionTypeId)!, row.value), row.id));
  }

  return valueIds;
}

async function createVariants(tx: Tx, productId: bigint, items: (Incoming & { sku: string })[]) {
  if (!items.length) return new Map<string, bigint>();
  const rows = await tx.variant.createManyAndReturn({
    data: items.map((v) => ({
      productId,
      skuCode: v.sku,
      price: v.price,
      promoPrice: v.promo_price ?? null,
      stockQty: v.stock_qty,
      imageUrl: v.image_url || null,
    })),
    select: { id: true, skuCode: true },
  });
  return new Map(rows.map((row) => [row.skuCode, row.id]));
}

async function linkOptions(
  tx: Tx,
  variants: { id: bigint; options: Record<string, string> }[],
  wanted: ProductInput["optionTypes"],
  valueIds: Map<string, bigint>
) {
  const data = variants.flatMap((variant) =>
    wanted.map((option) => ({
      variantId: variant.id,
      optionValueId: valueIds.get(valueKey(option.name, variant.options[option.name]))!,
    }))
  );
  if (data.length) await tx.variantOptionValue.createMany({ data });
}

export async function createProduct(tx: Tx, input: ProductInput) {
  await assertCategory(tx, input.product.category_id);

  const items = input.variants.map((v) => ({ ...v, sku: v.sku_code || makeSku(input.product.name, v.options) }));
  await assertSkusFree(tx, items.map((v) => v.sku));

  const product = await tx.product.create({ data: productData(input), select: { id: true } });
  const valueIds = await saveOptions(tx, product.id, input.optionTypes);
  const ids = await createVariants(tx, product.id, items);
  await linkOptions(tx, items.map((v) => ({ id: ids.get(v.sku)!, options: v.options })), input.optionTypes, valueIds);

  return Number(product.id);
}

export async function updateProduct(tx: Tx, id: number, input: ProductInput) {
  const productId = BigInt(id);
  const found = await tx.product.findUnique({ where: { id: productId }, select: { id: true } });
  if (!found) throw new HttpError("Product not found", 404);
  await assertCategory(tx, input.product.category_id);

  const stored = await tx.variant.findMany({ where: { productId } });
  const byId = new Map(stored.map((v) => [Number(v.id), v]));
  const sentIds = new Set(input.variants.flatMap((v) => (v.id ? [v.id] : [])));

  const items = input.variants.map((v) => {
    let target = v.id ? byId.get(v.id) : undefined;
    // An id is only ever honoured for this product's own items
    if (v.id && !target) {
      throw new HttpError("This product changed while you were editing. Reload the page and try again.", 409);
    }
    // Typing the code of a removed item brings that item back
    if (!v.id) target = stored.find((s) => s.skuCode === v.sku_code && !sentIds.has(Number(s.id)));
    return { ...v, target, sku: v.sku_code || target?.skuCode || makeSku(input.product.name, v.options) };
  });
  await assertSkusFree(tx, items.map((v) => v.sku), productId);

  await tx.product.update({ where: { id: productId }, data: productData(input), select: { id: true } });
  const valueIds = await saveOptions(tx, productId, input.optionTypes);

  const keptIds = items.flatMap((v) => (v.target ? [v.target.id] : []));
  await tx.variant.updateMany({
    where: { productId, id: { notIn: keptIds }, isActive: true },
    data: { isActive: false },
  });
  if (keptIds.length) await tx.variantOptionValue.deleteMany({ where: { variantId: { in: keptIds } } });

  for (const item of items) {
    const before = item.target;
    if (!before) continue;

    const promo = item.promo_price ?? null;
    const image = item.image_url || null;
    const oldPromo = before.promoPrice === null ? null : Number(before.promoPrice);
    if (
      before.skuCode !== item.sku ||
      Number(before.price) !== item.price ||
      oldPromo !== promo ||
      before.imageUrl !== image ||
      !before.isActive
    ) {
      await tx.variant.update({
        where: { id: before.id },
        data: { skuCode: item.sku, price: item.price, promoPrice: promo, imageUrl: image, isActive: true },
        select: { id: true },
      });
    }

    // Apply only what the admin changed, so sales made while the form was open are kept
    if (item.id && item.original_stock_qty !== undefined) {
      const change = item.stock_qty - item.original_stock_qty;
      if (change === 0) continue;
      const applied = await tx.variant.updateMany({
        where: { id: before.id, ...(change < 0 && { stockQty: { gte: -change } }) },
        data: { stockQty: { increment: change } },
      });
      if (applied.count === 0) await tx.variant.updateMany({ where: { id: before.id }, data: { stockQty: 0 } });
    } else {
      await tx.variant.updateMany({ where: { id: before.id }, data: { stockQty: item.stock_qty } });
    }
  }

  const newIds = await createVariants(tx, productId, items.filter((v) => !v.target));
  await linkOptions(
    tx,
    items.map((v) => ({ id: v.target?.id ?? newIds.get(v.sku)!, options: v.options })),
    input.optionTypes,
    valueIds
  );

  return id;
}
