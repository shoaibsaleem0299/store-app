export const FREE_SHIPPING_FROM = 5000; // PKR
export const SHIPPING_FEE = 250;

export function shippingFee(subtotal: number): number {
  return subtotal >= FREE_SHIPPING_FROM ? 0 : SHIPPING_FEE;
}
