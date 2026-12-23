import 'dotenv/config';
import bcrypt from 'bcryptjs';
import { PrismaClient, UserRole, CouponDiscountType, OrderStatus, PaymentMethod, PaymentStatus } from '@prisma/client';

const prisma = new PrismaClient();

async function main(): Promise<void> {
  console.log('Seeding SWIFTOO 2.0 PostgreSQL database...');

  const adminPasswordHash = await bcrypt.hash('Admin@123', 10);
  const partnerPasswordHash = await bcrypt.hash('Partner@123', 10);
  const customerPasswordHash = await bcrypt.hash('Customer@123', 10);

  // 1. Admin user
  const admin = await prisma.user.upsert({
    where: { email: 'admin@swiftoo.com' },
    update: {},
    create: {
      name: 'Master Admin',
      email: 'admin@swiftoo.com',
      phone: '9999999999',
      passwordHash: adminPasswordHash,
      role: UserRole.ADMIN,
    },
  });

  // 2. Delivery partners
  const partnerSpecs = [
    {
      name: 'Rahul Delivery',
      email: 'partner1@swiftoo.com',
      phone: '9876543210',
      vehicleType: 'Bike',
      vehicleNumber: 'KA-01-EF-1234',
      licenseNumber: 'DL1234567890',
      isOnline: true,
      isAvailable: true,
      lat: 12.9716,
      lng: 77.5946,
    },
    {
      name: 'Amit Logistics',
      email: 'partner2@swiftoo.com',
      phone: '9876543211',
      vehicleType: 'Scooter',
      vehicleNumber: 'KA-01-GH-5678',
      licenseNumber: 'DL0987654321',
      isOnline: true,
      isAvailable: true,
      lat: 12.9352,
      lng: 77.6245,
    },
    {
      name: 'Suresh Express',
      email: 'partner3@swiftoo.com',
      phone: '9876543212',
      vehicleType: 'Cycle',
      vehicleNumber: 'N/A',
      licenseNumber: 'LCN99887766',
      isOnline: false,
      isAvailable: true,
      lat: 12.9279,
      lng: 77.6271,
    },
  ];

  const partners = [];
  for (const spec of partnerSpecs) {
    const partner = await prisma.user.upsert({
      where: { email: spec.email },
      update: {},
      create: {
        name: spec.name,
        email: spec.email,
        phone: spec.phone,
        passwordHash: partnerPasswordHash,
        role: UserRole.DELIVERY_PARTNER,
        deliveryProfile: {
          create: {
            vehicleType: spec.vehicleType,
            vehicleNumber: spec.vehicleNumber,
            licenseNumber: spec.licenseNumber,
            isOnline: spec.isOnline,
            isAvailable: spec.isAvailable,
            currentLat: spec.lat,
            currentLng: spec.lng,
            commissionRate: 0.15,
            maxActiveOrders: 1,
          },
        },
      },
    });
    partners.push(partner);
  }

  // 3. Categories (21 categories from legacy seedData)
  const categoryData = [
    { name: 'Grocery and Staples', icon: '🛒', image: 'https://images.unsplash.com/photo-1542838132-92c53300491e' },
    { name: 'Rice and Grains', icon: '🌾', image: 'https://images.unsplash.com/photo-1586201375761-83865001e31c' },
    { name: 'Spices and Masala', icon: '🌶️', image: 'https://images.unsplash.com/photo-1596040033229-a9821ebd058d' },
    { name: 'Cooking Oils and Ghee', icon: '🫙', image: 'https://images.unsplash.com/photo-1474979266404-7eaacbcd87c5' },
    { name: 'Tea Coffee and Beverages', icon: '☕', image: 'https://images.unsplash.com/photo-1544787210-22bb83063851' },
    { name: 'Biscuits and Bakery Items', icon: '🥐', image: 'https://images.unsplash.com/photo-1558961363-fa8fdf82db35' },
    { name: 'Snacks and Ready to Eat Foods', icon: '🍿', image: 'https://images.unsplash.com/photo-1599490659223-e153c07ae934' },
    { name: 'Dry Fruits and Healthy Foods', icon: '🥜', image: 'https://images.unsplash.com/photo-1536510233921-8e5040fa?auto=format&fit=crop&q=80&w=800' },
    { name: 'Pickles Sauces and Condiments', icon: '🥫', image: 'https://images.unsplash.com/photo-1589135325022-69169d4949d4' },
    { name: 'Personal Care Products', icon: '🧴', image: 'https://images.unsplash.com/photo-1556228720-195a672e8a03' },
    { name: 'Hair Care Products', icon: '💇', image: 'https://images.unsplash.com/photo-1527799822394-46ad7358f14a' },
    { name: 'Skin Care and Beauty Products', icon: '✨', image: 'https://images.unsplash.com/photo-1571781926291-c477ebfd024b' },
    { name: 'Oral Care Products', icon: '🪥', image: 'https://images.unsplash.com/photo-1559591937-e6204d805f41' },
    { name: 'Baby Care Products', icon: '🍼', image: 'https://images.unsplash.com/photo-1515488487122-4588e14715ee' },
    { name: 'Health and Medicine Products', icon: '💊', image: 'https://images.unsplash.com/photo-1584308666744-24d5c474f2ae' },
    { name: 'Detergents and Laundry Products', icon: '🧺', image: 'https://images.unsplash.com/photo-1583947215259-38e31be8751f' },
    { name: 'Dishwash and Kitchen Cleaning', icon: '🧽', image: 'https://images.unsplash.com/photo-1563453392212-326f5e854473' },
    { name: 'Household Cleaning Products', icon: '🧹', image: 'https://images.unsplash.com/photo-1584622781564-1d9876a13d00' },
    { name: 'Mosquito and Pest Control', icon: '🦟', image: 'https://images.unsplash.com/photo-1629909613654-28a3a7c4a45e' },
    { name: 'Pooja and Religious Items', icon: '🪔', image: 'https://images.unsplash.com/photo-1530912185567-0c159846cd4d' },
    { name: 'Stationery and Small Utility Items', icon: '✏️', image: 'https://images.unsplash.com/photo-1456735190827-d1262f71b8a3' },
  ];

  const categories = [];
  for (let i = 0; i < categoryData.length; i++) {
    const cat = categoryData[i];
    const slug = cat.name.toLowerCase().replace(/ /g, '-').replace(/[^\w-]+/g, '');
    const record = await prisma.category.upsert({
      where: { slug },
      update: {},
      create: {
        name: cat.name,
        slug,
        icon: cat.icon,
        image: cat.image,
        sortOrder: i + 1,
        isActive: true,
      },
    });
    categories.push(record);
  }

  // 4. Products (idempotent by product name)
  const existingProducts = await prisma.product.findMany({ select: { name: true } });
  const existingNames = new Set(existingProducts.map((p) => p.name));

  const productSpecs = [
    { name: 'Fresh Banana', price: 49, mrp: 60 },
    { name: 'Red Onion', price: 45, mrp: 58 },
    { name: 'Organic Spinach', price: 35, mrp: 45 },
    { name: 'Golden Apple', price: 140, mrp: 175 },
    { name: 'Sweet Potato', price: 55, mrp: 70 },
    { name: 'Full Cream Milk', price: 66, mrp: 70 },
    { name: 'Brown Eggs 6pc', price: 78, mrp: 90 },
    { name: 'Salted Butter', price: 56, mrp: 60 },
    { name: 'Greek Yogurt', price: 95, mrp: 115 },
    { name: 'Paneer 200g', price: 89, mrp: 105 },
    { name: 'Potato Chips', price: 30, mrp: 35 },
    { name: 'Chocolate Cookies', price: 60, mrp: 75 },
    { name: 'Roasted Almonds', price: 249, mrp: 299 },
    { name: 'Spicy Namkeen', price: 45, mrp: 55 },
    { name: 'Popcorn', price: 40, mrp: 50 },
    { name: 'Orange Juice', price: 110, mrp: 130 },
    { name: 'Coconut Water', price: 65, mrp: 75 },
    { name: 'Cola 500ml', price: 40, mrp: 45 },
    { name: 'Green Tea', price: 165, mrp: 199 },
    { name: 'Energy Drink', price: 115, mrp: 125 },
    { name: 'Dishwash Liquid', price: 105, mrp: 125, catIndex: 16 },
    { name: 'Fabric Softener', price: 190, mrp: 225, catIndex: 15 },
    { name: 'Floor Cleaner', price: 135, mrp: 160, catIndex: 17 },
    { name: 'Toilet Paper', price: 149, mrp: 180, catIndex: 17 },
    { name: 'Garbage Bags', price: 85, mrp: 100, catIndex: 17 },
    // 10 Additional Seeded Products
    { name: 'Basmati Rice 1kg', price: 145, mrp: 175, catIndex: 1, weight: '1kg', unit: 'pack' },
    { name: 'Turmeric Powder 200g', price: 68, mrp: 85, catIndex: 2, weight: '200g', unit: 'pack' },
    { name: 'Cold Pressed Mustard Oil 1L', price: 195, mrp: 230, catIndex: 3, weight: '1L', unit: 'bottle' },
    { name: 'Filter Coffee 250g', price: 185, mrp: 220, catIndex: 4, weight: '250g', unit: 'pack' },
    { name: 'Whole Wheat Bread', price: 48, mrp: 55, catIndex: 5, weight: '400g', unit: 'pack' },
    { name: 'Cashew Nuts 250g', price: 279, mrp: 340, catIndex: 7, weight: '250g', unit: 'pack' },
    { name: 'Mango Pickle 300g', price: 92, mrp: 110, catIndex: 8, weight: '300g', unit: 'jar' },
    { name: 'Herbal Face Wash 100ml', price: 129, mrp: 160, catIndex: 11, weight: '100ml', unit: 'tube' },
    { name: 'Liquid Laundry Detergent 1L', price: 215, mrp: 260, catIndex: 15, weight: '1L', unit: 'bottle' },
    { name: 'Mosquito Vaporizer Refill', price: 88, mrp: 99, catIndex: 18, weight: '45ml', unit: 'piece' },
  ];

  for (let i = 0; i < productSpecs.length; i++) {
    const spec = productSpecs[i] as {
      name: string;
      price: number;
      mrp: number;
      catIndex?: number;
      weight?: string;
      unit?: string;
    };
    if (existingNames.has(spec.name)) continue;
    const cat = categories[spec.catIndex ?? i % categories.length];
    const discountPercent = Math.round(((spec.mrp - spec.price) / spec.mrp) * 100);
    const weight = spec.weight ?? '500g';
    const unit = spec.unit ?? 'piece';
    await prisma.product.create({
      data: {
        name: spec.name,
        description: `Experience the premium quality of our ${spec.name}. Carefully sourced and packed to ensure the highest standards of freshness and taste.`,
        categoryId: cat.id,
        pricePaise: spec.price * 100,
        mrpPaise: spec.mrp * 100,
        discountPercent,
        stock: 50,
        lowStockThreshold: 10,
        unit,
        weight,
        tags: ['fresh', 'grocery'],
        isActive: true,
        isHomePage: i < 12 || i >= 25,
        fastDelivery: true,
        easyRefunds: true,
        netQuantity: weight,
        countryOfOrigin: 'India',
        shelfLife: '5 Days',
        sellerName: 'SWIFTOO Retail Pvt Ltd',
        sellerAddress: 'Plot No. 42, Sector 18, Gurgaon, Haryana - 122015',
        highlights: [
          { label: 'Shelf Life', value: '4 - 7 Days' },
          { label: 'Type', value: 'Fresh' },
          { label: 'Net Quantity', value: weight },
        ],
        information: [
          { label: 'Storage', value: 'Keep in a cool and dry place' },
          { label: 'Disclaimer', value: 'Product images are for illustrative purposes only' },
        ],
        offers: [
          { text: 'FLAT ₹50 OFF with SWIFTOO50', color: '#B8381F' },
          { text: 'Free Delivery on orders above ₹299', color: '#0F7D45' },
        ],
        images: {
          create: [
            { url: `https://picsum.photos/seed/${spec.name.replace(/\s+/g, '')}1/600/600`, sortOrder: 0 },
            { url: `https://picsum.photos/seed/${spec.name.replace(/\s+/g, '')}2/600/600`, sortOrder: 1 },
          ],
        },
      },
    });
  }

  // 5. Coupons
  await prisma.coupon.upsert({
    where: { code: 'SWIFTOO50' },
    update: {},
    create: {
      code: 'SWIFTOO50',
      discountType: CouponDiscountType.FIXED,
      discountValue: 50,
      minOrderPaise: 20000,
      maxDiscountPaise: 5000,
      expiresAt: new Date('2028-12-31T23:59:59.000Z'),
      isActive: true,
    },
  });

  await prisma.coupon.upsert({
    where: { code: 'SAVE10' },
    update: {},
    create: {
      code: 'SAVE10',
      discountType: CouponDiscountType.PERCENTAGE,
      discountValue: 10,
      minOrderPaise: 15000,
      maxDiscountPaise: 10000,
      expiresAt: new Date('2028-12-31T23:59:59.000Z'),
      isActive: true,
    },
  });

  // 6. Test customers
  const customer = await prisma.user.upsert({
    where: { email: 'test@example.com' },
    update: {},
    create: {
      name: 'Test Customer',
      email: 'test@example.com',
      phone: '8888888888',
      passwordHash: customerPasswordHash,
      role: UserRole.CUSTOMER,
      addresses: {
        create: [
          {
            label: 'Home',
            street: 'Church Street, Ashok Nagar',
            city: 'Bangalore',
            pincode: '560001',
            phone: '8888888888',
            lat: 12.9756,
            lng: 77.6066,
            isDefault: true,
          },
        ],
      },
    },
  });

  await prisma.user.upsert({
    where: { email: 'customer2@swiftoo.com' },
    update: {},
    create: {
      name: 'Priya Sharma',
      email: 'customer2@swiftoo.com',
      phone: '8888888889',
      passwordHash: customerPasswordHash,
      role: UserRole.CUSTOMER,
      addresses: {
        create: [
          {
            label: 'Home',
            street: '100 Feet Road, Indiranagar',
            city: 'Bangalore',
            pincode: '560038',
            phone: '8888888889',
            lat: 12.9784,
            lng: 77.6408,
            isDefault: true,
          },
        ],
      },
    },
  });

  // 7. Sample orders (if none exist)
  const firstProduct = await prisma.product.findFirst();
  if (firstProduct && (await prisma.order.count()) === 0) {
    await prisma.order.create({
      data: {
        orderNumber: 'ORD001',
        customerId: customer.id,
        deliveryPartnerId: partners[0].id,
        status: OrderStatus.DELIVERED,
        subtotalPaise: 20000,
        discountPaise: 0,
        deliveryChargePaise: 4000,
        taxPaise: 1000,
        totalPaise: 25000,
        deliveryOtp: '4821',
        deliveredAt: new Date(),
        items: {
          create: [
            {
              productId: firstProduct.id,
              productName: firstProduct.name,
              quantity: 2,
              unitPricePaise: 10000,
              lineTotalPaise: 20000,
            },
          ],
        },
        addressSnapshot: {
          create: {
            label: 'Home',
            street: 'Church Street',
            city: 'Bangalore',
            pincode: '560001',
            lat: 12.9756,
            lng: 77.6066,
          },
        },
        payment: {
          create: {
            method: PaymentMethod.COD,
            status: PaymentStatus.COMPLETED,
            amountPaise: 25000,
            verifiedAt: new Date(),
          },
        },
        statusHistory: {
          create: [
            { status: OrderStatus.PLACED },
            { status: OrderStatus.PACKED },
            { status: OrderStatus.ASSIGNED },
            { status: OrderStatus.PICKED_UP },
            { status: OrderStatus.DELIVERED },
          ],
        },
      },
    });
  }

  // 8. Banners
  if ((await prisma.banner.count()) === 0) {
    await prisma.banner.createMany({
      data: [
        {
          title: '50% OFF ON FRESH FRUITS',
          image: 'https://images.unsplash.com/photo-1610832958506-aa56368176cf?auto=format&fit=crop&q=80&w=1600',
          link: '/category/grocery-and-staples',
          sortOrder: 1,
          isActive: true,
        },
        {
          title: 'ORGANIC VEGETABLES SPECIAL OFFER',
          image: 'https://images.unsplash.com/photo-1540420773420-3366772f4999?auto=format&fit=crop&q=80&w=1600',
          link: '/category/grocery-and-staples',
          sortOrder: 2,
          isActive: true,
        },
        {
          title: 'LIGHTNING FAST 10 MIN DELIVERY',
          image: 'https://images.unsplash.com/photo-1542838132-92c53300491e?auto=format&fit=crop&q=80&w=1600',
          link: '/category/all',
          sortOrder: 3,
          isActive: true,
        },
      ],
    });
  }

  console.log(`Seed complete! Admin: ${admin.email}, Customer: ${customer.email}`);
}

main()
  .catch((err) => {
    console.error('Seed error:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
