export function canAddToCart(currentQuantity: number, stock: number): boolean {
  return (
    Number.isInteger(currentQuantity) &&
    currentQuantity >= 0 &&
    Number.isInteger(stock) &&
    stock > currentQuantity
  )
}
