const baseProducts = [
  {
    id: 'apple-imac',
    name: 'Apple iMac',
    title: '2022 Apple iMac with Retina 5K Display 8GB RAM, 256GB SSD',
    image: 'computer.png',
    price: 2856.3,
    oldPrice: 3225.6,
    description: 'Apple iMac with Retina 5K display, 8GB RAM and 256GB SSD.',
  },
  {
    id: 'philips-headphones',
    name: 'Philips Headphones',
    title: 'Philips H4205 On-Ear Wireless Headphones with 32mm Drivers',
    image: 'imgsp4.png',
    price: 154,
    oldPrice: 184,
    description: 'Wireless on-ear headphones with comfortable fit and rich sound.',
  },
  {
    id: 'macbook-air',
    name: 'MacBook Air',
    title: '2020 Apple MacBook Air Laptop: Apple M1 Chip, 13-inch',
    image: 'imgsp5.png',
    price: 2325.3,
    oldPrice: 2625.6,
    description: 'Lightweight Apple MacBook Air with M1 chip and Retina display.',
  },
  {
    id: 'apple-watch',
    name: 'Apple Watch',
    title: 'Apple Watch Series 8 GPS 45mm Smart Watch',
    image: 'smartwatches.png',
    price: 530.3,
    oldPrice: 560.6,
    description: 'Apple Watch Series 8 with GPS and a bright always-on display.',
  },
  {
    id: 'security-camera',
    name: 'Security Camera',
    title: 'Kami by YI 4pc 1080p Home Security Cameras',
    image: 'outdoor.png',
    price: 156.3,
    oldPrice: 250,
    description: '1080p home security camera set for monitoring your home.',
  },
];

export function getCatalog() {
  return baseProducts.flatMap((product) => [
    product,
    ...Array.from({ length: 24 }, (_, index) => {
      const offerNumber = index + 2;
      const price = Number((product.price * (0.72 + index * 0.035)).toFixed(2));
      return {
        ...product,
        id: `${product.id}-offer-${String(offerNumber).padStart(2, '0')}`,
        price,
        offerNumber,
        description: `${product.description} — offer ${offerNumber} with a different price.`,
      };
    }),
  ]);
}
