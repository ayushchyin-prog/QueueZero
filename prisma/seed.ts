import {
  PrismaClient,
  RoleType,
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
  WasteReason,
  InventoryTxType,
} from '@prisma/client';
import bcrypt from 'bcryptjs';
import crypto from 'crypto';

const prisma = new PrismaClient();

// Development-only demo password. Never use in production!
const DEV_PASSWORD = 'CampusDevPassword!2026';

async function main() {
  console.log('Seeding Smart Canteen Pre-Order & Token System (DEV ONLY)...');

  const passwordHash = await bcrypt.hash(DEV_PASSWORD, 10);

  // 1. Main Canteen + Counters
  const mainCanteen = await prisma.canteen.upsert({
    where: { code: 'MAIN' },
    update: {},
    create: {
      name: 'Main Campus Canteen',
      code: 'MAIN',
      location: 'Central Academic Quad, Ground Floor',
      description:
        'Primary college dining hall serving South Indian breakfast, thalis, snacks, combos, and hot beverages across 3 pickup counters.',
      openingTime: '07:30',
      closingTime: '21:30',
      acceptsCash: true,
    },
  });

  const counterDefs = [
    { name: 'Counter 1 (Dosa & Breakfast)', code: 'C1' },
    { name: 'Counter 2 (Meals & Combos)', code: 'C2' },
    { name: 'Counter 3 (Express Chai & Snacks)', code: 'C3' },
  ];
  const counters: Array<{ id: string; name: string; code: string }> = [];
  for (const c of counterDefs) {
    const created = await prisma.counter.upsert({
      where: { canteenId_code: { canteenId: mainCanteen.id, code: c.code } },
      update: { name: c.name },
      create: { canteenId: mainCanteen.id, ...c },
    });
    counters.push(created);
  }

  // 2. Users: 1 Admin (from env), 1 Manager, 5 Staff, 50 Students
  const adminName = process.env.ADMIN_NAME || 'Ankit';
  const adminEmail = process.env.ADMIN_EMAIL || 'ankit@campus.edu';
  const adminPasswordRaw = process.env.ADMIN_PASSWORD || DEV_PASSWORD;
  const adminPasswordHash = await bcrypt.hash(adminPasswordRaw, 10);

  await prisma.user.deleteMany({
    where: { email: 'admin@campus.edu', NOT: { email: adminEmail } },
  });

  const admin = await prisma.user.upsert({
    where: { email: adminEmail },
    update: {
      name: adminName,
      passwordHash: adminPasswordHash,
      role: RoleType.ADMIN,
      isActive: true,
    },
    create: {
      email: adminEmail,
      passwordHash: adminPasswordHash,
      name: adminName,
      phone: '+91-9800000001',
      role: RoleType.ADMIN,
    },
  });

  const manager = await prisma.user.upsert({
    where: { email: 'manager@campus.edu' },
    update: {},
    create: {
      email: 'manager@campus.edu',
      passwordHash,
      name: 'Rajesh Sharma',
      phone: '+91-9800000002',
      role: RoleType.MANAGER,
    },
  });
  await prisma.staffProfile.upsert({
    where: { userId: manager.id },
    update: {},
    create: {
      userId: manager.id,
      employeeCode: 'MGR-001',
      designation: 'Canteen Operations Manager',
      canteenId: mainCanteen.id,
    },
  });

  const staffDefs = [
    { email: 'staff1@campus.edu', name: 'Suresh Nair', emp: 'STF-101', designation: 'Head Chef' },
    { email: 'staff2@campus.edu', name: 'Meena Kumari', emp: 'STF-102', designation: 'Pickup Counter Lead' },
    { email: 'staff3@campus.edu', name: 'Vikram Joshi', emp: 'STF-103', designation: 'Beverage Specialist' },
    { email: 'staff4@campus.edu', name: 'Deepak Patel', emp: 'STF-104', designation: 'Kitchen Staff' },
    { email: 'staff5@campus.edu', name: 'Pooja Singh', emp: 'STF-105', designation: 'QR Verifier' },
  ];
  const staffIds: string[] = [];
  for (const s of staffDefs) {
    const u = await prisma.user.upsert({
      where: { email: s.email },
      update: {},
      create: {
        email: s.email,
        passwordHash,
        name: s.name,
        phone: '+91-9800000100',
        role: RoleType.STAFF,
      },
    });
    await prisma.staffProfile.upsert({
      where: { userId: u.id },
      update: {},
      create: {
        userId: u.id,
        employeeCode: s.emp,
        designation: s.designation,
        canteenId: mainCanteen.id,
      },
    });
    staffIds.push(u.id);
  }

  const depts = ['CSE', 'ECE', 'ME', 'CE', 'AI & DS'];
  const studentIds: string[] = [];
  for (let i = 1; i <= 50; i++) {
    const num = String(i).padStart(3, '0');
    const u = await prisma.user.upsert({
      where: { email: `student${i}@campus.edu` },
      update: {},
      create: {
        email: `student${i}@campus.edu`,
        passwordHash,
        name: i === 1 ? 'Aarav Mehta' : `Student ${num}`,
        phone: `+91-98111${String(10000 + i).slice(1)}`,
        role: RoleType.STUDENT,
      },
    });
    await prisma.studentProfile.upsert({
      where: { userId: u.id },
      update: {},
      create: {
        userId: u.id,
        rollNumber: `2026CS${num}`,
        department: depts[i % depts.length],
        year: (i % 4) + 1,
      },
    });
    studentIds.push(u.id);
  }

  // 3. Categories
  const categoryDefs = [
    { name: "Today's Special", slug: 'todays-special', sortOrder: 0 },
    { name: 'Breakfast', slug: 'breakfast', sortOrder: 1 },
    { name: 'Lunch', slug: 'lunch', sortOrder: 2 },
    { name: 'Snacks', slug: 'snacks', sortOrder: 3 },
    { name: 'Beverages', slug: 'beverages', sortOrder: 4 },
    { name: 'Combos', slug: 'combos', sortOrder: 5 },
    { name: 'Specials', slug: 'specials', sortOrder: 6 },
  ];
  const categories: Record<string, string> = {};
  for (const cat of categoryDefs) {
    const created = await prisma.category.upsert({
      where: { slug: cat.slug },
      update: { name: cat.name, sortOrder: cat.sortOrder },
      create: cat,
    });
    categories[cat.slug] = created.id;
  }

  // 4. Inventory Items (including Samosa stock demo & low stock demo)
  const invDefs = [
    { name: 'Samosa Batch', sku: 'INV-SAMOSA', currentStock: 12, minStock: 5, unit: 'pcs' },
    { name: 'Dosa Batter', sku: 'INV-BATTER', currentStock: 18, minStock: 5, unit: 'kg' },
    { name: 'Basmati Rice', sku: 'INV-RICE', currentStock: 40, minStock: 12, unit: 'kg' },
    { name: 'Fresh Paneer', sku: 'INV-PANEER', currentStock: 3.5, minStock: 5, unit: 'kg' }, // LOW
    { name: 'Assam Tea Leaves', sku: 'INV-TEA', currentStock: 8, minStock: 2, unit: 'kg' },
    { name: 'Cold Coffee Premix', sku: 'INV-COFFEE', currentStock: 2.0, minStock: 3, unit: 'kg' }, // LOW
  ];
  const inventoryMap: Record<string, string> = {};
  for (const inv of invDefs) {
    const created = await prisma.inventoryItem.upsert({
      where: { canteenId_sku: { canteenId: mainCanteen.id, sku: inv.sku } },
      update: {},
      create: { canteenId: mainCanteen.id, ...inv },
    });
    inventoryMap[inv.sku] = created.id;
    const count = await prisma.inventoryTransaction.count({ where: { inventoryItemId: created.id } });
    if (count === 0) {
      await prisma.inventoryTransaction.create({
        data: {
          inventoryItemId: created.id,
          type: InventoryTxType.RESTOCK,
          quantityDelta: inv.currentStock,
          previousStock: 0,
          newStock: inv.currentStock,
          reason: 'Opening day stock',
          createdById: admin.id,
        },
      });
    }
  }

  // 5. Menu Items (including Today's Special items)
  const menuDefs = [
    {
      name: 'Chef Special Paneer Tikka Roll',
      slug: 'chef-special-paneer-tikka-roll',
      cat: 'todays-special',
      price: 85,
      prepTimeMins: 8,
      isVeg: true,
      isAvailable: true,
      tags: ["Today's Special", 'Chef Choice'],
      description: 'Char-grilled smoky paneer tikka wrapped in flaky paratha with mint mayo and pickled onions.',
      imageUrl: 'https://images.unsplash.com/photo-1626700051175-6818013e1d4f?auto=format&fit=crop&w=600&q=80',
      invSku: 'INV-PANEER',
    },
    {
      name: 'Special Crispy Cheese Masala Dosa',
      slug: 'special-crispy-cheese-masala-dosa',
      cat: 'todays-special',
      price: 75,
      prepTimeMins: 8,
      isVeg: true,
      isAvailable: true,
      tags: ["Today's Special", 'Bestseller'],
      description: 'Golden butter-roasted dosa layered with spiced potato masala, melted cheese, and fresh chutneys.',
      imageUrl: 'https://images.unsplash.com/photo-1668236543090-82eba5ee5976?auto=format&fit=crop&w=600&q=80',
      invSku: 'INV-BATTER',
    },
    {
      name: 'Chef Special Butter Chicken Bowl',
      slug: 'chef-special-butter-chicken-bowl',
      cat: 'todays-special',
      price: 155,
      prepTimeMins: 10,
      isVeg: false,
      isAvailable: true,
      tags: ["Today's Special", 'Signature'],
      description: 'Creamy spiced butter chicken served over fragrant saffron basmati rice with kachumber salad.',
      imageUrl: 'https://images.unsplash.com/photo-1603894584373-5ac82b2ae398?auto=format&fit=crop&w=600&q=80',
      invSku: 'INV-RICE',
    },
    {
      name: 'Masala Dosa',
      slug: 'masala-dosa',
      cat: 'breakfast',
      price: 60,
      prepTimeMins: 8,
      isVeg: true,
      isAvailable: true,
      tags: ['Bestseller', 'South Indian'],
      description: 'Crispy rice crepe stuffed with spiced potato masala, coconut chutney, and sambar.',
      imageUrl: 'https://images.unsplash.com/photo-1668236543090-82eba5ee5976?auto=format&fit=crop&w=600&q=80',
      invSku: 'INV-BATTER',
    },
    {
      name: 'Idli Sambar (3 Pcs)',
      slug: 'idli-sambar',
      cat: 'breakfast',
      price: 45,
      prepTimeMins: 5,
      isVeg: true,
      isAvailable: true,
      tags: ['Healthy', 'Light'],
      description: 'Steamed fluffy rice cakes served with hot lentil sambar and chutney.',
      imageUrl: 'https://images.unsplash.com/photo-1589301760014-d929f3979dbc?auto=format&fit=crop&w=600&q=80',
    },
    {
      name: 'Poha & Sev',
      slug: 'poha-sev',
      cat: 'breakfast',
      price: 35,
      prepTimeMins: 4,
      isVeg: true,
      isAvailable: true,
      tags: ['Quick', 'Morning'],
      description: 'Flattened rice tempered with mustard seeds, peanuts, lemon, and crunchy sev.',
      imageUrl: 'https://images.unsplash.com/photo-1645177628172-a94c1f96e6db?auto=format&fit=crop&w=600&q=80',
    },
    {
      name: 'Aloo Paratha & Curd',
      slug: 'aloo-paratha-curd',
      cat: 'breakfast',
      price: 55,
      prepTimeMins: 8,
      isVeg: true,
      isAvailable: true,
      tags: ['Filling'],
      description: 'Whole wheat paratha stuffed with spiced potato mash, butter, and cool curd.',
      imageUrl: 'https://images.unsplash.com/photo-1626132647523-66f5bf380027?auto=format&fit=crop&w=600&q=80',
    },
    {
      name: 'Hyderabadi Veg Biryani',
      slug: 'hyderabadi-veg-biryani',
      cat: 'lunch',
      price: 105,
      prepTimeMins: 10,
      isVeg: true,
      isAvailable: true,
      tags: ['Lunch Favorite'],
      description: 'Fragrant saffron basmati rice layered with spiced vegetables and mint raita.',
      imageUrl: 'https://images.unsplash.com/photo-1563379091339-03b21ab4a4f8?auto=format&fit=crop&w=600&q=80',
      invSku: 'INV-RICE',
    },
    {
      name: 'Chicken Dum Biryani',
      slug: 'chicken-dum-biryani',
      cat: 'lunch',
      price: 140,
      prepTimeMins: 12,
      isVeg: false,
      isAvailable: true,
      tags: ['Popular', 'High Protein'],
      description: 'Slow-cooked basmati rice with tender spiced chicken and cool raita.',
      imageUrl: 'https://images.unsplash.com/photo-1589302168068-964664d93dc0?auto=format&fit=crop&w=600&q=80',
    },
    {
      name: 'Paneer Butter Masala Bowl',
      slug: 'paneer-butter-masala-bowl',
      cat: 'lunch',
      price: 115,
      prepTimeMins: 10,
      isVeg: true,
      isAvailable: true,
      tags: ['Rich & Creamy'],
      description: 'Soft paneer cubes simmered in tomato-cashew gravy over jeera rice.',
      imageUrl: 'https://images.unsplash.com/photo-1631452180519-c014fe946bc7?auto=format&fit=crop&w=600&q=80',
      invSku: 'INV-PANEER',
    },
    {
      name: 'Campus Deluxe Thali',
      slug: 'campus-deluxe-thali',
      cat: 'lunch',
      price: 125,
      prepTimeMins: 8,
      isVeg: true,
      isAvailable: true,
      tags: ['Balanced Meal'],
      description: 'Dal tadka, paneer sabzi, 3 rotis, rice, salad, and gulab jamun.',
      imageUrl: 'https://images.unsplash.com/photo-1546833999-b9f581a1996d?auto=format&fit=crop&w=600&q=80',
    },
    {
      name: 'Rajma Chawal',
      slug: 'rajma-chawal',
      cat: 'lunch',
      price: 85,
      prepTimeMins: 6,
      isVeg: true,
      isAvailable: true,
      tags: ['Comfort'],
      description: 'Home-style red kidney bean curry served with steamed basmati rice.',
      imageUrl: 'https://images.unsplash.com/photo-1585937421612-70a008356fbe?auto=format&fit=crop&w=600&q=80',
    },
    {
      name: 'Crispy Samosa (2 Pcs)',
      slug: 'crispy-samosa',
      cat: 'snacks',
      price: 30,
      prepTimeMins: 3,
      isVeg: true,
      isAvailable: true,
      tags: ['Express', 'Bestseller'],
      description: 'Golden pastry filled with spiced potatoes and peas, served with mint & tamarind chutney.',
      imageUrl: 'https://images.unsplash.com/photo-1601050690597-df0568f70950?auto=format&fit=crop&w=600&q=80',
      invSku: 'INV-SAMOSA',
    },
    {
      name: 'Veg Grilled Cheese Sandwich',
      slug: 'veg-grilled-sandwich',
      cat: 'snacks',
      price: 65,
      prepTimeMins: 6,
      isVeg: true,
      isAvailable: true,
      tags: ['Cheesy'],
      description: 'Toasted triple-decker sandwich packed with peppers, corn, and melted cheese.',
      imageUrl: 'https://images.unsplash.com/photo-1528735602780-2552fd46c7af?auto=format&fit=crop&w=600&q=80',
    },
    {
      name: 'Crispy Chicken Burger',
      slug: 'crispy-chicken-burger',
      cat: 'snacks',
      price: 95,
      prepTimeMins: 9,
      isVeg: false,
      isAvailable: true,
      tags: ['Crunchy'],
      description: 'Spiced crispy chicken fillet, cheddar slice, lettuce, and chipotle mayo.',
      imageUrl: 'https://images.unsplash.com/photo-1568901346375-23c9450c58cd?auto=format&fit=crop&w=600&q=80',
    },
    {
      name: 'Classic Veg Maggi',
      slug: 'classic-veg-maggi',
      cat: 'snacks',
      price: 45,
      prepTimeMins: 5,
      isVeg: true,
      isAvailable: true,
      tags: ['Campus Classic'],
      description: 'Hot masala noodles tossed with sweet corn, peas, and butter.',
      imageUrl: 'https://images.unsplash.com/photo-1612929633738-8fe44f7ec841?auto=format&fit=crop&w=600&q=80',
    },
    {
      name: 'Paneer Tikka Roll',
      slug: 'paneer-tikka-roll',
      cat: 'snacks',
      price: 85,
      prepTimeMins: 7,
      isVeg: true,
      isAvailable: true,
      tags: ['Grab & Go'],
      description: 'Char-grilled paneer tikka wrapped in flaky paratha with mint chutney.',
      imageUrl: 'https://images.unsplash.com/photo-1626700051175-6818013e1d4f?auto=format&fit=crop&w=600&q=80',
    },
    {
      name: 'Peri Peri Fries',
      slug: 'peri-peri-fries',
      cat: 'snacks',
      price: 60,
      prepTimeMins: 5,
      isVeg: true,
      isAvailable: true,
      tags: ['Spicy'],
      description: 'Crispy potato fries dusted with peri-peri spice blend and garlic dip.',
      imageUrl: 'https://images.unsplash.com/photo-1573080496219-bb080dd4f877?auto=format&fit=crop&w=600&q=80',
    },
    {
      name: 'Adrak Masala Tea',
      slug: 'adrak-masala-tea',
      cat: 'beverages',
      price: 20,
      prepTimeMins: 3,
      isVeg: true,
      isAvailable: true,
      tags: ['Express', 'Bestseller'],
      description: 'Freshly brewed ginger-cardamom milk tea.',
      imageUrl: 'https://images.unsplash.com/photo-1561336313-0bd5e0b27ec8?auto=format&fit=crop&w=600&q=80',
      invSku: 'INV-TEA',
    },
    {
      name: 'Iced Cold Coffee',
      slug: 'iced-cold-coffee',
      cat: 'beverages',
      price: 55,
      prepTimeMins: 4,
      isVeg: true,
      isAvailable: true,
      tags: ['Chilled'],
      description: 'Espresso blended with chilled milk, cocoa, and vanilla ice cream.',
      imageUrl: 'https://images.unsplash.com/photo-1461023058943-07fcbe16d735?auto=format&fit=crop&w=600&q=80',
      invSku: 'INV-COFFEE',
    },
    {
      name: 'Fresh Watermelon Cooler',
      slug: 'watermelon-cooler',
      cat: 'beverages',
      price: 45,
      prepTimeMins: 3,
      isVeg: true,
      isAvailable: true,
      tags: ['Refreshing'],
      description: 'Cold-pressed watermelon juice with fresh mint and lime.',
      imageUrl: 'https://images.unsplash.com/photo-1513558161293-cdaf765ed2fd?auto=format&fit=crop&w=600&q=80',
    },
    {
      name: 'Dosa + Tea Break Combo',
      slug: 'dosa-tea-combo',
      cat: 'combos',
      price: 75,
      prepTimeMins: 8,
      isVeg: true,
      isAvailable: true,
      tags: ['Save ₹5'],
      description: 'Crispy Masala Dosa paired with a steaming cup of Adrak Masala Tea.',
      imageUrl: 'https://images.unsplash.com/photo-1668236543090-82eba5ee5976?auto=format&fit=crop&w=600&q=80',
    },
    {
      name: 'Burger + Fries + Coffee Combo',
      slug: 'burger-fries-coffee-combo',
      cat: 'combos',
      price: 179,
      prepTimeMins: 10,
      isVeg: false,
      isAvailable: true,
      tags: ['Value Combo'],
      description: 'Crispy Chicken Burger, Peri Peri Fries, and Iced Cold Coffee.',
      imageUrl: 'https://images.unsplash.com/photo-1594212699903-ec8a3eca50f5?auto=format&fit=crop&w=600&q=80',
    },
    {
      name: 'Chole Bhature Platter',
      slug: 'chole-bhature-platter',
      cat: 'specials',
      price: 95,
      prepTimeMins: 10,
      isVeg: true,
      isAvailable: false, // Out of stock demo item
      tags: ['Chef Special'],
      description: 'Fluffy golden bhaturas with spiced Pindi chole and pickled onions.',
      imageUrl: 'https://images.unsplash.com/photo-1626132647523-66f5bf380027?auto=format&fit=crop&w=600&q=80',
    },
    {
      name: 'Schezwan Hakka Noodles',
      slug: 'schezwan-hakka-noodles',
      cat: 'specials',
      price: 90,
      prepTimeMins: 9,
      isVeg: true,
      isAvailable: true,
      tags: ['Indo-Chinese'],
      description: 'Wok-tossed noodles with crisp veggies and house Schezwan glaze.',
      imageUrl: 'https://images.unsplash.com/photo-1585032226651-759b368d7246?auto=format&fit=crop&w=600&q=80',
    },
  ];

  const menuItems: Array<{ id: string; name: string; price: number }> = [];
  for (const m of menuDefs) {
    const created = await prisma.menuItem.upsert({
      where: { slug: m.slug },
      update: {
        name: m.name,
        price: m.price,
        prepTimeMins: m.prepTimeMins,
        isAvailable: m.isAvailable,
      },
      create: {
        canteenId: mainCanteen.id,
        categoryId: categories[m.cat],
        name: m.name,
        slug: m.slug,
        description: m.description,
        price: m.price,
        imageUrl: m.imageUrl,
        prepTimeMins: m.prepTimeMins,
        isVeg: m.isVeg,
        isAvailable: m.isAvailable,
        tags: m.tags,
        inventoryItemId: m.invSku ? inventoryMap[m.invSku] : null,
        ratingAvg: 4.6,
        ratingCount: 14,
      },
    });
    menuItems.push({ id: created.id, name: created.name, price: created.price });
  }

  // 6. Pickup Slots for Today and Tomorrow
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const tomorrow = new Date(today);
  tomorrow.setDate(today.getDate() + 1);

  const slotTimes = [
    { start: '08:30', end: '08:45', label: '08:30 – 08:45' },
    { start: '10:30', end: '10:45', label: '10:30 – 10:45' },
    { start: '12:00', end: '12:15', label: '12:00 – 12:15' },
    { start: '12:15', end: '12:30', label: '12:15 – 12:30' },
    { start: '12:30', end: '12:45', label: '12:30 – 12:45' },
    { start: '12:45', end: '13:00', label: '12:45 – 13:00' },
    { start: '16:30', end: '16:45', label: '16:30 – 16:45' },
    { start: '18:00', end: '18:15', label: '18:00 – 18:15' },
  ];

  const todaySlots: string[] = [];
  for (const day of [today, tomorrow]) {
    for (const s of slotTimes) {
      const slot = await prisma.pickupSlot.upsert({
        where: {
          canteenId_slotDate_startTime: {
            canteenId: mainCanteen.id,
            slotDate: day,
            startTime: s.start,
          },
        },
        update: {},
        create: {
          canteenId: mainCanteen.id,
          slotDate: day,
          startTime: s.start,
          endTime: s.end,
          label: s.label,
          maxCapacity: 25,
          bookedCount: s.start === '12:30' && day.getTime() === today.getTime() ? 18 : 4,
        },
      });
      if (day.getTime() === today.getTime()) todaySlots.push(slot.id);
    }
  }

  // 7. Sample Orders (Active Queue + Historical for Analytics & AI Forecast)
  const existingOrders = await prisma.order.count();
  if (existingOrders === 0) {
    const activeTokens = [
      { token: 'A101', status: OrderStatus.READY, studentIdx: 1, counterIdx: 0 },
      { token: 'A102', status: OrderStatus.READY, studentIdx: 2, counterIdx: 1 },
      { token: 'A103', status: OrderStatus.PREPARING, studentIdx: 0, counterIdx: 0 },
      { token: 'A104', status: OrderStatus.PREPARING, studentIdx: 3, counterIdx: 1 },
      { token: 'A105', status: OrderStatus.RECEIVED, studentIdx: 4, counterIdx: 2 },
    ];

    for (let i = 0; i < 35; i++) {
      const isLive = i < activeTokens.length;
      const daysAgo = isLive ? 0 : Math.floor((i - activeTokens.length) / 3);
      const createdAt = new Date();
      createdAt.setDate(createdAt.getDate() - daysAgo);
      if (!isLive) {
        createdAt.setHours(9 + (i % 10), (i * 11) % 60, 0, 0);
      }

      const activeSpec = isLive ? activeTokens[i] : null;
      const status: OrderStatus = activeSpec
        ? activeSpec.status
        : i % 10 === 0
        ? OrderStatus.CANCELLED
        : OrderStatus.COLLECTED;

      const studentId = activeSpec
        ? studentIds[activeSpec.studentIdx]
        : studentIds[i % studentIds.length];
      const counter = activeSpec
        ? counters[activeSpec.counterIdx]
        : counters[i % counters.length];

      const item1 = menuItems[i % menuItems.length];
      const item2 = menuItems[(i + 9) % menuItems.length];
      const qty1 = (i % 2) + 1;
      const subtotal = item1.price * qty1 + item2.price;
      const taxAmount = Math.round(subtotal * 0.05 * 100) / 100;
      const totalAmount = Math.round((subtotal + taxAmount) * 100) / 100;
      const orderNumber = `SC-2026-${String(100 + i).padStart(5, '0')}`;
      const tokenCode = activeSpec ? activeSpec.token : `B${100 + i}`;
      const qrSignature = crypto
        .createHash('sha256')
        .update(`${orderNumber}:${tokenCode}:seed`)
        .digest('hex');

      const order = await prisma.order.create({
        data: {
          orderNumber,
          userId: studentId,
          canteenId: mainCanteen.id,
          counterId: counter.id,
          pickupSlotId: todaySlots[i % todaySlots.length],
          status,
          subtotal,
          taxAmount,
          totalAmount,
          estimatedReadyAt: new Date(createdAt.getTime() + 12 * 60 * 1000),
          receivedAt: status !== OrderStatus.CANCELLED ? createdAt : null,
          preparingAt: ['PREPARING', 'READY', 'COLLECTED'].includes(status) ? createdAt : null,
          readyAt: ['READY', 'COLLECTED'].includes(status) ? createdAt : null,
          collectedAt: status === 'COLLECTED' ? createdAt : null,
          cancelledAt: status === 'CANCELLED' ? createdAt : null,
          createdAt,
          items: {
            create: [
              {
                menuItemId: item1.id,
                itemName: item1.name,
                unitPrice: item1.price,
                quantity: qty1,
                totalPrice: item1.price * qty1,
              },
              {
                menuItemId: item2.id,
                itemName: item2.name,
                unitPrice: item2.price,
                quantity: 1,
                totalPrice: item2.price,
              },
            ],
          },
          statusHistory: {
            create: [
              { toStatus: OrderStatus.PLACED, note: 'Order submitted', createdAt },
              {
                fromStatus: OrderStatus.PLACED,
                toStatus: status,
                note: `Seed state: ${status}`,
                createdAt,
              },
            ],
          },
          payment: {
            create: {
              method: i % 3 === 0 ? PaymentMethod.CASH : PaymentMethod.MOCK_PAYMENT,
              status:
                status === 'CANCELLED' ? PaymentStatus.REFUNDED : PaymentStatus.SUCCESS,
              amount: totalAmount,
              provider: 'mock',
              providerPaymentId: `pay_seed_${i}`,
              paidAt: status === 'CANCELLED' ? null : createdAt,
            },
          },
          token: {
            create: {
              tokenCode,
              qrSignature,
              expiresAt: new Date(Date.now() + 12 * 3600 * 1000),
              isCollected: status === 'COLLECTED',
              collectedAt: status === 'COLLECTED' ? createdAt : null,
              verifiedById: status === 'COLLECTED' ? staffIds[0] : null,
            },
          },
        },
      });

      if (status === 'COLLECTED' && i < 12) {
        await prisma.review.create({
          data: {
            orderId: order.id,
            userId: studentId,
            rating: 5,
            comment: 'Super fast pickup and piping hot food!',
          },
        });
      }
    }
  }

  // 8. Sample Waste Records
  const wasteCount = await prisma.wasteRecord.count();
  if (wasteCount === 0) {
    await prisma.wasteRecord.createMany({
      data: [
        {
          canteenId: mainCanteen.id,
          itemName: 'Hyderabadi Veg Biryani',
          preparedQty: 120,
          soldQty: 112,
          wastedQty: 8,
          wastePct: 6.67,
          reason: WasteReason.OVERPRODUCTION,
          recordedById: staffIds[0],
        },
        {
          canteenId: mainCanteen.id,
          itemName: 'Masala Dosa',
          preparedQty: 180,
          soldQty: 175,
          wastedQty: 5,
          wastePct: 2.78,
          reason: WasteReason.DAMAGED,
          recordedById: staffIds[0],
        },
      ],
    });
  }

  // 9. Demo Favorites & Notification for student1
  const favCount = await prisma.favoriteItem.count({ where: { userId: studentIds[0] } });
  if (favCount === 0) {
    await prisma.favoriteItem.createMany({
      data: [
        { userId: studentIds[0], menuItemId: menuItems[0].id },
        { userId: studentIds[0], menuItemId: menuItems[9].id },
        { userId: studentIds[0], menuItemId: menuItems[15].id },
      ],
    });
    await prisma.notification.create({
      data: {
        userId: studentIds[0],
        type: 'ORDER_PREPARING',
        title: 'Your order A103 is being prepared',
        message: 'Chef has started preparing your order. Track live queue position anytime.',
      },
    });
  }

  console.log('Seed completed! Admin account configured from environment.');
}

main()
  .catch((err) => {
    console.error('Seed error:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
