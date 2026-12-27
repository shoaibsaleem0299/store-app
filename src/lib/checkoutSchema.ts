import { z } from "zod";

export const MAX_QUANTITY_PER_ITEM = 50;

const text = (label: string, min: number, max: number) =>
  z.string().trim().min(min, `${label} is too short`).max(max, `${label} is too long`);

/** Accepts 03xx, 923xx and +923xx and stores them all as 03xxxxxxxxx. */
const phone = z
  .string()
  .transform((value) => value.replace(/[\s()-]/g, ""))
  .pipe(z.string().regex(/^(\+92|92|0)3\d{9}$/, "Enter a valid mobile number, such as 03001234567"))
  .transform((value) => `0${value.slice(-10)}`);

export const cartItemSchema = z.object({
  variant_id: z.coerce.number().int().positive(),
  quantity: z
    .number()
    .int("Quantity must be a whole number")
    .min(1, "Quantity must be at least 1")
    .max(MAX_QUANTITY_PER_ITEM, `You can order at most ${MAX_QUANTITY_PER_ITEM} of one item`),
});

export const checkoutSchema = z.object({
  cartItems: z.array(cartItemSchema).min(1, "Cart is empty.").max(50, "Too many items in one order"),
  shipping_address: z.object({
    fullName: text("Full name", 2, 100),
    phone,
    email: z.string().trim().email("Invalid email address").or(z.literal("")).optional(),
    addressLine: text("Address", 5, 300),
    city: text("City", 2, 80),
    state: text("Province", 2, 80),
    country: z.string().trim().max(80).default("Pakistan"),
    zipCode: z.string().trim().max(20).optional(),
  }),
});

export type CheckoutInput = z.infer<typeof checkoutSchema>;
