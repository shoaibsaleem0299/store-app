import { z } from "zod";

// Used by the admin form and by the server, so both refuse the same things.

const money = (message: string) =>
  z.number({ required_error: message, invalid_type_error: message }).positive(message).max(10_000_000, "Price is too high");

const imageLink = z
  .string()
  .trim()
  .max(1000)
  .refine((value) => /^(https?:\/\/|\/)/.test(value), "Image link must start with http");

const variantSchema = z.object({
  id: z.number().int().positive().optional(), // only for items already saved
  sku_code: z.string().trim().max(64, "Item code is too long").default(""),
  price: money("Enter a price above 0"),
  promo_price: money("Promo price must be above 0, or left empty").nullable().optional(),
  stock_qty: z
    .number({ required_error: "Enter the stock quantity", invalid_type_error: "Enter the stock quantity" })
    .int("Stock must be a whole number")
    .min(0, "Stock cannot be negative")
    .max(1_000_000, "Stock is too high"),
  original_stock_qty: z.number().int().optional(), // stock shown when the form was opened
  image_url: imageLink.nullable().optional(),
  options: z.record(z.string(), z.string()).default({}),
});

const optionSchema = z.object({
  name: z.string().trim().min(1, "Give every option a name").max(50),
  values: z.array(z.string().trim().min(1).max(80)).min(1, "Give every option at least one value").max(100),
});

export const productSchema = z
  .object({
    product: z.object({
      name: z.string().trim().min(2, "Enter the product name").max(200),
      description: z.string().trim().max(5000).nullable().optional(),
      brand: z.string().trim().max(100).nullable().optional(),
      category_id: z
        .number({ required_error: "Choose a category", invalid_type_error: "Choose a category" })
        .int()
        .positive("Choose a category"),
      base_images: z.array(imageLink).max(12, "At most 12 product images").default([]),
    }),
    optionTypes: z.array(optionSchema).max(3, "At most 3 options").default([]),
    variants: z.array(variantSchema).min(1, "Add at least one item with a price and stock").max(100),
  })
  .superRefine(({ optionTypes, variants }, ctx) => {
    const fail = (message: string) => ctx.addIssue({ code: z.ZodIssueCode.custom, message });
    const repeats = (list: string[]) => new Set(list).size !== list.length;

    if (repeats(optionTypes.map((o) => o.name.toLowerCase()))) fail("Two options have the same name");
    for (const option of optionTypes) {
      if (repeats(option.values.map((v) => v.toLowerCase()))) fail(`"${option.name}" has the same value twice`);
    }
    if (optionTypes.length === 0 && variants.length !== 1) {
      fail("A product without options has exactly one price and stock");
    }

    const combinations = new Set<string>();
    variants.forEach((variant, index) => {
      const item = `Item ${index + 1}`;
      for (const option of optionTypes) {
        if (!option.values.includes(variant.options[option.name])) fail(`${item}: choose a value for "${option.name}"`);
      }
      const combination = JSON.stringify(optionTypes.map((o) => variant.options[o.name]));
      if (optionTypes.length && combinations.has(combination)) fail(`${item} has the same choices as another item`);
      combinations.add(combination);

      if (variant.promo_price != null && variant.promo_price >= variant.price) {
        fail(`${item}: promo price must be lower than the price`);
      }
    });

    if (repeats(variants.map((v) => v.sku_code).filter(Boolean))) fail("Two items have the same item code");
    if (repeats(variants.flatMap((v) => (v.id ? [String(v.id)] : [])))) fail("The same item was sent twice");
  });

export type ProductInput = z.infer<typeof productSchema>;

/** The first problem, naming the item row when the message does not already. */
export function firstProblem(error: z.ZodError): string {
  const { path, message } = error.issues[0];
  return path[0] === "variants" && typeof path[1] === "number" ? `Item ${path[1] + 1}: ${message}` : message;
}
