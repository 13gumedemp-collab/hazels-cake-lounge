// One price list, shown on the Price Guide page and offered when making an
// invoice, so the two can never disagree.
export type PriceItem = {
  item: string;
  size: string;
  price: string;
};

export const CAKES: PriceItem[] = [
  { item: "Vanilla cake", size: "8 inch", price: "R400" },
  { item: "Lemon cake", size: "8 inch", price: "R420" },
  { item: "Strawberry vanilla cake", size: "8 inch", price: "R450" },
  { item: "Chocolate cake", size: "8 inch", price: "R500" },
  { item: "Carrot cake", size: "8 inch", price: "R520" },
  { item: "Red velvet cake", size: "8 inch", price: "R550" },
  { item: "Chocolate caramel cake", size: "8 inch", price: "R550" },
  { item: "Chocolate Oreo cake", size: "8 inch", price: "R550" },
  { item: "Chocolate cherry cake", size: "8 inch", price: "R550" },
];

export const BISCUITS: PriceItem[] = [
  { item: "Assorted biscuits", size: "500 g", price: "R125" },
  { item: "Assorted biscuits", size: "1 kg", price: "R180" },
  { item: "Assorted biscuits", size: "5 L", price: "R350" },
  { item: "Assorted biscuits", size: "10 L", price: "R700" },
  { item: "Assorted biscuits", size: "20 L", price: "R1200" },
  { item: "Butter biscuits", size: "500 g", price: "R125" },
  { item: "Butter biscuits", size: "1 kg", price: "R180" },
  { item: "Butter biscuits", size: "5 L", price: "R350" },
  { item: "Butter biscuits", size: "10 L", price: "R700" },
  { item: "Butter biscuits", size: "20 L", price: "R1200" },
  { item: "Ginger biscuits", size: "500 g", price: "R125" },
  { item: "Ginger biscuits", size: "1 kg", price: "R180" },
  { item: "Ginger biscuits", size: "5 L", price: "R350" },
  { item: "Ginger biscuits", size: "10 L", price: "R700" },
  { item: "Ginger biscuits", size: "20 L", price: "R1200" },
  { item: "Choc chip biscuits", size: "500 g", price: "R125" },
  { item: "Choc chip biscuits", size: "1 kg", price: "R180" },
  { item: "Choc chip biscuits", size: "5 L", price: "R350" },
  { item: "Choc chip biscuits", size: "10 L", price: "R700" },
  { item: "Choc chip biscuits", size: "20 L", price: "R1200" },
  { item: "Jam tarts", size: "5 L", price: "R350" },
  { item: "Jam tarts", size: "10 L", price: "R700" },
  { item: "Jam tarts", size: "20 L", price: "R1200" },
  { item: "Scones", size: "5 L", price: "R280" },
  { item: "Scones", size: "10 L", price: "R550" },
  { item: "Scones", size: "20 L", price: "R1000" },
];

export const RUSKS: PriceItem[] = [
  { item: "Rusks", size: "500 g", price: "R70" },
  { item: "Buttermilk rusks", size: "500 g", price: "R70" },
  { item: "All bran rusks", size: "500 g", price: "R90" },
  { item: "Raisin rusks", size: "500 g", price: "R90" },
];

export const PRICE_GROUPS = [
  { title: "Everyday cakes", items: CAKES },
  { title: "Biscuits and baked treats", items: BISCUITS },
  { title: "Rusks", items: RUSKS },
];
