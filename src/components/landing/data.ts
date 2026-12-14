// Images generated with Magnific for the landing page (public/landing).
// Names live in messages/landing (`products[id]`), category labels in `sells`.
export const wall = [
  { id: "abaya", src: "/landing/abaya.webp", price: 45000 },
  { id: "perfume", src: "/landing/perfume.webp", price: 40000 },
  { id: "sneakers", src: "/landing/sneakers.webp", price: 38000 },
  { id: "necklace", src: "/landing/necklace.webp", price: 210000 },
  { id: "kleicha", src: "/landing/kleicha.webp", price: 18000 },
  { id: "handbag", src: "/landing/handbag.webp", price: 52000 },
  { id: "skincare", src: "/landing/skincare.webp", price: 22000 },
  { id: "hoodie", src: "/landing/hoodie.webp", price: 30000 },
  { id: "roses", src: "/landing/roses.webp", price: 25000 },
  { id: "watch", src: "/landing/watch.webp", price: 65000 },
  { id: "baby", src: "/landing/baby.webp", price: 27000 },
  { id: "earbuds", src: "/landing/earbuds.webp", price: 35000 },
] as const;

export type WallItem = (typeof wall)[number];
