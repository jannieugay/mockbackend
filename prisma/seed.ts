import { PrismaClient, MovementType, ProductStatus } from '@prisma/client';
import * as bcrypt from 'bcrypt';

const prisma = new PrismaClient();

async function main() {
  console.log('Seeding CampusCart lookup tables...');

  // 1. Roles
  const roleNames = ['customer', 'admin'];
  for (const role_name of roleNames) {
    await prisma.role.upsert({
      where: { role_name },
      update: {},
      create: { role_name },
    });
  }

  // 2. Order Statuses
  const orderStatuses = [
    'pending',
    'confirmed',
    'processing',
    'shipped',
    'delivered',
    'cancelled',
  ];
  for (const status_name of orderStatuses) {
    await prisma.orderStatus.upsert({
      where: { status_name },
      update: {},
      create: { status_name },
    });
  }

  // 3. Payment Methods
  const paymentMethods = ['cod', 'gcash', 'maya', 'bank_transfer', 'card'];
  for (const method_name of paymentMethods) {
    await prisma.paymentMethod.upsert({
      where: { method_name },
      update: {},
      create: { method_name },
    });
  }

  // 4. Payment Statuses
  const paymentStatuses = ['pending', 'paid', 'failed', 'refunded'];
  for (const status_name of paymentStatuses) {
    await prisma.paymentStatus.upsert({
      where: { status_name },
      update: {},
      create: { status_name },
    });
  }

  const adminRole = await prisma.role.findUniqueOrThrow({
    where: { role_name: 'admin' },
  });
  const customerRole = await prisma.role.findUniqueOrThrow({
    where: { role_name: 'customer' },
  });

  // 5. Demo Accounts (strictly fictional data per RA 10173 guidelines)
  const adminPassword = process.env.SEED_ADMIN_PASSWORD ?? 'Admin@123456';
  const customerPassword = process.env.SEED_CUSTOMER_PASSWORD ?? 'Customer@123456';

  const adminHash = await bcrypt.hash(adminPassword, 10);
  const customerHash = await bcrypt.hash(customerPassword, 10);

  const adminUser = await prisma.user.upsert({
    where: { email: 'admin@campuscart.example.com' },
    update: {},
    create: {
      role_id: adminRole.role_id,
      first_name: 'Elena',
      last_name: 'Reyes',
      email: 'admin@campuscart.example.com',
      password_hash: adminHash,
      account_status: 'active',
    },
  });

  const customerUser = await prisma.user.upsert({
    where: { email: 'jason.anderson@example.com' },
    update: {},
    create: {
      role_id: customerRole.role_id,
      first_name: 'Jason Clark',
      last_name: 'Anderson',
      email: 'jason.anderson@example.com',
      password_hash: customerHash,
      account_status: 'active',
    },
  });

  // Ensure carts exist for seeded customers
  await prisma.cart.upsert({
    where: { user_id: customerUser.user_id },
    update: {},
    create: { user_id: customerUser.user_id },
  });

  // Seed default address for sample customer if none exists
  const existingAddresses = await prisma.address.count({
    where: { user_id: customerUser.user_id },
  });
  if (existingAddresses === 0) {
    await prisma.address.create({
      data: {
        user_id: customerUser.user_id,
        address_label: 'Campus Dorm',
        recipient_name: 'Jason Clark Anderson',
        phone_number: '+639171234567',
        address_line: 'Room 204, University Residence Hall',
        barangay: 'Ampayon',
        city: 'Butuan City',
        province: 'Agusan del Norte',
        postal_code: '8600',
        is_default: true,
      },
    });
  }

  // 6. Categories
  const categoryData = [
    {
      category_name: 'School Supplies',
      description: 'Notebooks, pens, highlighters, folders, and classroom essentials.',
    },
    {
      category_name: 'Tech Accessories',
      description: 'USB-C hubs, laptop sleeves, flash drives, and mobile accessories.',
    },
    {
      category_name: 'Campus Merchandise',
      description: 'Official university hoodies, lanyards, tote bags, and tumblers.',
    },
  ];

  const categories: Record<string, bigint> = {};
  for (const cat of categoryData) {
    const saved = await prisma.category.upsert({
      where: { category_name: cat.category_name },
      update: {},
      create: cat,
    });
    categories[cat.category_name] = saved.category_id;
  }

  // 7. Products
  const sampleProducts = [
    {
      category_id: categories['School Supplies'],
      sku: 'CC-SUP-001',
      product_name: 'CampusCart Spiral Notebook A5 (80 Leaves)',
      description: 'Smooth 80gsm grid-ruled notebook ideal for engineering and IT notes.',
      price: '85.00',
      stock_quantity: 120,
      status: ProductStatus.active,
      image_url: 'https://cdn.campuscart.example.com/products/notebook-a5.jpg',
    },
    {
      category_id: categories['School Supplies'],
      sku: 'CC-SUP-002',
      product_name: 'Gel Pen Set (0.5mm, 6 Colors)',
      description: 'Quick-dry smudge-resistant gel ink pens for note-taking.',
      price: '149.00',
      stock_quantity: 75,
      status: ProductStatus.active,
      image_url: 'https://cdn.campuscart.example.com/products/gel-pens-6pk.jpg',
    },
    {
      category_id: categories['Tech Accessories'],
      sku: 'CC-TEC-001',
      product_name: '6-in-1 USB-C Multiport Hub',
      description: 'HDMI 4K, 3x USB 3.0, SD/TF card reader, and 100W PD pass-through.',
      price: '899.00',
      stock_quantity: 25,
      status: ProductStatus.active,
      image_url: 'https://cdn.campuscart.example.com/products/usbc-hub.jpg',
    },
    {
      category_id: categories['Tech Accessories'],
      sku: 'CC-TEC-002',
      product_name: 'Water-Resistant 14-inch Laptop Sleeve',
      description: 'Padded neoprene sleeve with front accessory pocket.',
      price: '499.00',
      stock_quantity: 8,
      status: ProductStatus.active,
      image_url: 'https://cdn.campuscart.example.com/products/laptop-sleeve.jpg',
    },
    {
      category_id: categories['Campus Merchandise'],
      sku: 'CC-MRC-001',
      product_name: 'University Lanyard with ID Holder',
      description: 'Woven polyester lanyard with detachable buckle and clear badge sleeve.',
      price: '120.00',
      stock_quantity: 200,
      status: ProductStatus.active,
      image_url: 'https://cdn.campuscart.example.com/products/campus-lanyard.jpg',
    },
    {
      category_id: categories['Campus Merchandise'],
      sku: 'CC-MRC-002',
      product_name: 'Insulated Campus Tumbler (500ml)',
      description: 'Double-walled stainless steel tumbler with laser-engraved emblem.',
      price: '550.00',
      stock_quantity: 35,
      status: ProductStatus.active,
      image_url: 'https://cdn.campuscart.example.com/products/campus-tumbler.jpg',
    },
  ];

  for (const item of sampleProducts) {
    const existing = await prisma.product.findUnique({
      where: { sku: item.sku },
    });

    if (!existing) {
      const created = await prisma.product.create({
        data: {
          category_id: item.category_id,
          sku: item.sku,
          product_name: item.product_name,
          description: item.description,
          price: item.price,
          stock_quantity: item.stock_quantity,
          status: item.status,
          images: {
            create: {
              image_url: item.image_url,
              is_primary: true,
              sort_order: 0,
            },
          },
        },
      });

      await prisma.inventoryMovement.create({
        data: {
          product_id: created.product_id,
          created_by: adminUser.user_id,
          movement_type: MovementType.stock_in,
          quantity_change: item.stock_quantity,
          notes: 'Initial catalog seed stock',
        },
      });
    }
  }

  console.log('CampusCart database seed completed.');
}

main()
  .catch((err) => {
    console.error('Seed failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
