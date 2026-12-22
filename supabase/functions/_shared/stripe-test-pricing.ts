// Fixed sandbox price. All amounts are integer euro cents.
export function testPricing(firstEnrollment: boolean) {
  const price = 5000;
  const commission = Math.round(price * 15 / 100);
  const discount = firstEnrollment ? Math.round(price * 5 / 100) : 0;
  return {
    price,
    discount,
    amount: price - discount,
    fee: commission - discount,
    school: price - commission,
  };
}
