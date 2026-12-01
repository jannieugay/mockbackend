import { Prisma, ProductStatus } from '@prisma/client';
import * as bcrypt from 'bcrypt';

export class InMemoryPrismaService {
  private seq = {
    role: 2n,
    user: 1n,
    address: 0n,
    category: 0n,
    product: 0n,
    image: 0n,
    cart: 0n,
    cartItem: 0n,
    order: 0n,
    orderItem: 0n,
    orderAddress: 0n,
    payment: 0n,
    history: 0n,
    movement: 0n,
  };

  roles = [
    { role_id: 1n, role_name: 'customer' },
    { role_id: 2n, role_name: 'admin' },
  ];

  orderStatuses = [
    { order_status_id: 1n, status_name: 'pending' },
    { order_status_id: 2n, status_name: 'confirmed' },
    { order_status_id: 3n, status_name: 'processing' },
    { order_status_id: 4n, status_name: 'shipped' },
    { order_status_id: 5n, status_name: 'delivered' },
    { order_status_id: 6n, status_name: 'cancelled' },
  ];

  paymentMethods = [
    { payment_method_id: 1n, method_name: 'cod' },
    { payment_method_id: 2n, method_name: 'gcash' },
    { payment_method_id: 3n, method_name: 'maya' },
    { payment_method_id: 4n, method_name: 'bank_transfer' },
    { payment_method_id: 5n, method_name: 'card' },
  ];

  paymentStatuses = [
    { payment_status_id: 1n, status_name: 'pending' },
    { payment_status_id: 2n, status_name: 'paid' },
    { payment_status_id: 3n, status_name: 'failed' },
    { payment_status_id: 4n, status_name: 'refunded' },
  ];

  users: any[] = [];
  addresses: any[] = [];
  categories: any[] = [];
  products: any[] = [];
  productImages: any[] = [];
  carts: any[] = [];
  cartItems: any[] = [];
  orders: any[] = [];
  orderItems: any[] = [];
  orderAddresses: any[] = [];
  payments: any[] = [];
  orderStatusHistoryRows: any[] = [];
  inventoryMovements: any[] = [];

  async initSeed() {
    const adminHash = await bcrypt.hash('Admin@123456', 10);
    this.users = [
      {
        user_id: 1n,
        role_id: 2n,
        first_name: 'Elena',
        last_name: 'Reyes',
        email: 'admin@campuscart.example.com',
        password_hash: adminHash,
        account_status: 'active',
        created_at: new Date(),
        updated_at: new Date(),
      },
    ];
  }

  async onModuleInit() {}
  async onModuleDestroy() {}

  async $transaction<T>(fn: (tx: this) => Promise<T>): Promise<T> {
    return fn(this);
  }

  private hydrateUser(u: any) {
    if (!u) return null;
    const role = this.roles.find((r) => r.role_id === u.role_id);
    const addresses = this.addresses.filter((a) => a.user_id === u.user_id);
    return { ...u, role, addresses };
  }

  private hydrateProduct(p: any) {
    if (!p) return null;
    const category = this.categories.find((c) => c.category_id === p.category_id);
    const images = this.productImages
      .filter((img) => img.product_id === p.product_id)
      .sort((a, b) => Number(b.is_primary) - Number(a.is_primary) || a.sort_order - b.sort_order);
    return { ...p, category, images };
  }

  private hydrateOrder(o: any) {
    if (!o) return null;
    const order_status = this.orderStatuses.find(
      (s) => s.order_status_id === o.order_status_id,
    );
    const items = this.orderItems.filter((i) => i.order_id === o.order_id);
    const order_address =
      this.orderAddresses.find((a) => a.order_id === o.order_id) ?? null;
    const rawPayment =
      this.payments.find((p) => p.order_id === o.order_id) ?? null;
    const payment = rawPayment
      ? {
          ...rawPayment,
          payment_method: this.paymentMethods.find(
            (m) => m.payment_method_id === rawPayment.payment_method_id,
          ),
          payment_status: this.paymentStatuses.find(
            (s) => s.payment_status_id === rawPayment.payment_status_id,
          ),
        }
      : null;

    return {
      ...o,
      order_status,
      items,
      order_address,
      payment,
      _count: { items: items.length },
    };
  }

  role = {
    findUnique: async ({ where }: any) =>
      this.roles.find((r) => r.role_name === where.role_name) ?? null,
  };

  user = {
    findUnique: async ({ where }: any) => {
      const found = this.users.find((u) =>
        where.user_id !== undefined
          ? u.user_id === where.user_id
          : u.email === where.email,
      );
      return this.hydrateUser(found);
    },
    findFirst: async ({ where }: any) => {
      const found = this.users.find(
        (u) =>
          u.email === where.email &&
          (!where.NOT || u.user_id !== where.NOT.user_id),
      );
      return this.hydrateUser(found);
    },
    findMany: async ({ where, skip = 0, take = 20 }: any) => {
      let res = this.users.map((u) => this.hydrateUser(u));
      if (where?.account_status) {
        res = res.filter((u) => u.account_status === where.account_status);
      }
      if (where?.role?.role_name) {
        res = res.filter((u) => u.role.role_name === where.role.role_name);
      }
      return res.slice(skip, skip + take);
    },
    count: async ({ where }: any = {}) => {
      let res = this.users.map((u) => this.hydrateUser(u));
      if (where?.account_status) {
        res = res.filter((u) => u.account_status === where.account_status);
      }
      if (where?.role?.role_name) {
        res = res.filter((u) => u.role.role_name === where.role.role_name);
      }
      return res.length;
    },
    create: async ({ data }: any) => {
      const u = {
        ...data,
        user_id: ++this.seq.user,
        created_at: new Date(),
        updated_at: new Date(),
      };
      this.users.push(u);
      return this.hydrateUser(u);
    },
    update: async ({ where, data }: any) => {
      const idx = this.users.findIndex((u) => u.user_id === where.user_id);
      this.users[idx] = { ...this.users[idx], ...data, updated_at: new Date() };
      return this.hydrateUser(this.users[idx]);
    },
  };

  address = {
    findMany: async ({ where }: any) =>
      this.addresses.filter((a) => a.user_id === where.user_id),
    findFirst: async ({ where }: any) =>
      this.addresses.find(
        (a) =>
          (where.address_id === undefined || a.address_id === where.address_id) &&
          a.user_id === where.user_id,
      ) ?? null,
    count: async ({ where }: any) =>
      this.addresses.filter((a) => a.user_id === where.user_id).length,
    updateMany: async ({ where, data }: any) => {
      this.addresses.forEach((a) => {
        if (
          a.user_id === where.user_id &&
          (!where.NOT || a.address_id !== where.NOT.address_id)
        ) {
          Object.assign(a, data);
        }
      });
      return { count: 1 };
    },
    create: async ({ data }: any) => {
      const addr = {
        ...data,
        address_id: ++this.seq.address,
        created_at: new Date(),
        updated_at: new Date(),
      };
      this.addresses.push(addr);
      return addr;
    },
    update: async ({ where, data }: any) => {
      const idx = this.addresses.findIndex(
        (a) => a.address_id === where.address_id,
      );
      const filtered = Object.fromEntries(
        Object.entries(data).filter(([, v]) => v !== undefined),
      );
      this.addresses[idx] = {
        ...this.addresses[idx],
        ...filtered,
        updated_at: new Date(),
      };
      return this.addresses[idx];
    },
    delete: async ({ where }: any) => {
      this.addresses = this.addresses.filter(
        (a) => a.address_id !== where.address_id,
      );
    },
  };

  category = {
    findMany: async ({ where }: any = {}) => {
      let res = this.categories;
      if (where?.status) {
        res = res.filter((c) => c.status === where.status);
      }
      return res.map((c) => ({
        ...c,
        _count: {
          products: this.products.filter((p) => p.category_id === c.category_id)
            .length,
        },
      }));
    },
    findUnique: async ({ where }: any) => {
      const c = this.categories.find((cat) =>
        where.category_id !== undefined
          ? cat.category_id === where.category_id
          : cat.category_name === where.category_name,
      );
      if (!c) return null;
      return {
        ...c,
        _count: {
          products: this.products.filter((p) => p.category_id === c.category_id)
            .length,
        },
      };
    },
    findFirst: async ({ where }: any) =>
      this.categories.find(
        (c) =>
          c.category_name === where.category_name &&
          (!where.NOT || c.category_id !== where.NOT.category_id),
      ) ?? null,
    create: async ({ data }: any) => {
      const c = {
        ...data,
        category_id: ++this.seq.category,
        created_at: new Date(),
        updated_at: new Date(),
      };
      this.categories.push(c);
      return c;
    },
    update: async ({ where, data }: any) => {
      const idx = this.categories.findIndex(
        (c) => c.category_id === where.category_id,
      );
      const filtered = Object.fromEntries(
        Object.entries(data).filter(([, v]) => v !== undefined),
      );
      this.categories[idx] = { ...this.categories[idx], ...filtered };
      return this.categories[idx];
    },
    delete: async ({ where }: any) => {
      this.categories = this.categories.filter(
        (c) => c.category_id !== where.category_id,
      );
    },
  };

  product = {
    findMany: async ({ where = {}, skip = 0, take = 20 }: any) => {
      let res = this.products;
      if (where.status?.not) {
        res = res.filter((p) => p.status !== where.status.not);
      } else if (typeof where.status === 'string') {
        res = res.filter((p) => p.status === where.status);
      }
      if (where.category_id !== undefined) {
        res = res.filter((p) => p.category_id === where.category_id);
      }
      if (where.stock_quantity?.lte !== undefined) {
        res = res.filter((p) => p.stock_quantity <= where.stock_quantity.lte);
      }
      return res.slice(skip, skip + take).map((p) => this.hydrateProduct(p));
    },
    count: async ({ where = {} }: any = {}) => {
      let res = this.products;
      if (where.status?.not) {
        res = res.filter((p) => p.status !== where.status.not);
      }
      if (where.category_id !== undefined) {
        res = res.filter((p) => p.category_id === where.category_id);
      }
      return res.length;
    },
    findUnique: async ({ where }: any) => {
      const p = this.products.find((prod) =>
        where.product_id !== undefined
          ? prod.product_id === where.product_id
          : prod.sku === where.sku,
      );
      return this.hydrateProduct(p);
    },
    findUniqueOrThrow: async (args: any) => {
      const p = await this.product.findUnique(args);
      if (!p) throw new Error('Product not found');
      return p;
    },
    findFirst: async ({ where }: any) =>
      this.products.find(
        (p) =>
          p.sku === where.sku && (!where.NOT || p.product_id !== where.NOT.product_id),
      ) ?? null,
    create: async ({ data }: any) => {
      const p = {
        ...data,
        product_id: ++this.seq.product,
        price: new Prisma.Decimal(data.price),
        created_at: new Date(),
        updated_at: new Date(),
      };
      this.products.push(p);
      return this.hydrateProduct(p);
    },
    update: async ({ where, data }: any) => {
      const idx = this.products.findIndex(
        (p) => p.product_id === where.product_id,
      );
      const next = { ...this.products[idx] };
      for (const [k, v] of Object.entries(data)) {
        if (v === undefined) continue;
        if (k === 'stock_quantity' && typeof v === 'object' && v !== null) {
          if ('increment' in v) next.stock_quantity += (v as any).increment;
          if ('decrement' in v) next.stock_quantity -= (v as any).decrement;
        } else if (k === 'price') {
          next.price = new Prisma.Decimal(v as string);
        } else {
          next[k] = v;
        }
      }
      next.updated_at = new Date();
      this.products[idx] = next;
      return this.hydrateProduct(next);
    },
    updateMany: async ({ where, data }: any) => {
      let count = 0;
      this.products.forEach((p, idx) => {
        if (
          p.product_id === where.product_id &&
          p.status === where.status &&
          p.stock_quantity >= where.stock_quantity.gte
        ) {
          this.products[idx] = {
            ...p,
            stock_quantity: p.stock_quantity - data.stock_quantity.decrement,
            updated_at: new Date(),
          };
          count++;
        }
      });
      return { count };
    },
  };

  productImage = {
    count: async ({ where }: any) =>
      this.productImages.filter((i) => i.product_id === where.product_id).length,
    findFirst: async ({ where }: any) =>
      this.productImages.find(
        (i) => i.image_id === where.image_id && i.product_id === where.product_id,
      ) ?? null,
    updateMany: async ({ where, data }: any) => {
      this.productImages.forEach((i) => {
        if (i.product_id === where.product_id) Object.assign(i, data);
      });
    },
    create: async ({ data }: any) => {
      const img = { ...data, image_id: ++this.seq.image, created_at: new Date() };
      this.productImages.push(img);
      return img;
    },
    delete: async ({ where }: any) => {
      this.productImages = this.productImages.filter(
        (i) => i.image_id !== where.image_id,
      );
    },
  };

  cart = {
    findUnique: async ({ where }: any) => {
      const c = this.carts.find((cart) =>
        where.user_id !== undefined
          ? cart.user_id === where.user_id
          : cart.cart_id === where.cart_id,
      );
      if (!c) return null;
      const items = this.cartItems
        .filter((i) => i.cart_id === c.cart_id)
        .map((i) => ({
          ...i,
          product: this.hydrateProduct(
            this.products.find((p) => p.product_id === i.product_id),
          ),
        }));
      return { ...c, items };
    },
    findUniqueOrThrow: async (args: any) => {
      const c = await this.cart.findUnique(args);
      if (!c) throw new Error('Cart not found');
      return c;
    },
    create: async ({ data }: any) => {
      const c = {
        ...data,
        cart_id: ++this.seq.cart,
        created_at: new Date(),
        updated_at: new Date(),
      };
      this.carts.push(c);
      return c;
    },
  };

  cartItem = {
    findUnique: async ({ where }: any) =>
      this.cartItems.find(
        (i) =>
          i.cart_id === where.cart_id_product_id.cart_id &&
          i.product_id === where.cart_id_product_id.product_id,
      ) ?? null,
    findFirst: async ({ where }: any) => {
      const i = this.cartItems.find(
        (ci) =>
          ci.cart_item_id === where.cart_item_id &&
          ci.cart_id === where.cart_id,
      );
      if (!i) return null;
      return {
        ...i,
        product: this.products.find((p) => p.product_id === i.product_id),
      };
    },
    create: async ({ data }: any) => {
      const item = {
        ...data,
        cart_item_id: ++this.seq.cartItem,
        created_at: new Date(),
        updated_at: new Date(),
      };
      this.cartItems.push(item);
      return item;
    },
    update: async ({ where, data }: any) => {
      const idx = this.cartItems.findIndex(
        (i) => i.cart_item_id === where.cart_item_id,
      );
      this.cartItems[idx] = { ...this.cartItems[idx], ...data };
      return this.cartItems[idx];
    },
    delete: async ({ where }: any) => {
      this.cartItems = this.cartItems.filter(
        (i) => i.cart_item_id !== where.cart_item_id,
      );
    },
    deleteMany: async ({ where }: any) => {
      this.cartItems = this.cartItems.filter((i) => i.cart_id !== where.cart_id);
    },
  };

  orderStatus = {
    findMany: async () => this.orderStatuses,
    findUnique: async ({ where }: any) =>
      this.orderStatuses.find((s) => s.status_name === where.status_name) ??
      null,
  };

  paymentMethod = {
    findUnique: async ({ where }: any) =>
      this.paymentMethods.find((m) => m.method_name === where.method_name) ??
      null,
  };

  paymentStatus = {
    findUnique: async ({ where }: any) =>
      this.paymentStatuses.find((s) => s.status_name === where.status_name) ??
      null,
  };

  order = {
    create: async ({ data }: any) => {
      const orderId = ++this.seq.order;
      const o = {
        order_id: orderId,
        user_id: data.user_id,
        order_status_id: data.order_status_id,
        order_number: data.order_number,
        customer_name: data.customer_name,
        customer_email: data.customer_email,
        customer_phone: data.customer_phone,
        subtotal: new Prisma.Decimal(data.subtotal),
        shipping_fee: new Prisma.Decimal(data.shipping_fee),
        total_amount: new Prisma.Decimal(data.total_amount),
        placed_at: new Date(),
        created_at: new Date(),
        updated_at: new Date(),
      };
      this.orders.push(o);

      for (const item of data.items.create) {
        this.orderItems.push({
          order_item_id: ++this.seq.orderItem,
          order_id: orderId,
          product_id: item.product_id,
          product_name: item.product_name,
          quantity: item.quantity,
          unit_price: new Prisma.Decimal(item.unit_price),
          subtotal: new Prisma.Decimal(item.subtotal),
        });
      }

      this.orderAddresses.push({
        order_address_id: ++this.seq.orderAddress,
        order_id: orderId,
        ...data.order_address.create,
      });

      this.orderStatusHistoryRows.push({
        status_history_id: ++this.seq.history,
        order_id: orderId,
        ...data.status_history.create,
        created_at: new Date(),
      });

      return this.hydrateOrder(o);
    },
    findMany: async ({ where = {}, skip = 0, take = 20 }: any) => {
      let res = this.orders.map((o) => this.hydrateOrder(o));
      if (where.user_id !== undefined) {
        res = res.filter((o) => o.user_id === where.user_id);
      }
      if (where.order_status?.status_name) {
        res = res.filter(
          (o) => o.order_status.status_name === where.order_status.status_name,
        );
      }
      return res.slice(skip, skip + take);
    },
    count: async ({ where = {} }: any = {}) => {
      let res = this.orders.map((o) => this.hydrateOrder(o));
      if (where.user_id !== undefined) {
        res = res.filter((o) => o.user_id === where.user_id);
      }
      return res.length;
    },
    findFirst: async ({ where }: any) => {
      const o = this.orders.find(
        (ord) =>
          ord.order_id === where.order_id &&
          (where.user_id === undefined || ord.user_id === where.user_id),
      );
      return this.hydrateOrder(o);
    },
    findUnique: async ({ where }: any) => {
      const o = this.orders.find((ord) => ord.order_id === where.order_id);
      return this.hydrateOrder(o);
    },
    update: async ({ where, data }: any) => {
      const idx = this.orders.findIndex((o) => o.order_id === where.order_id);
      this.orders[idx] = {
        ...this.orders[idx],
        ...data,
        updated_at: new Date(),
      };
      return this.hydrateOrder(this.orders[idx]);
    },
    groupBy: async () => {
      const counts = new Map<bigint, number>();
      for (const o of this.orders) {
        counts.set(o.order_status_id, (counts.get(o.order_status_id) ?? 0) + 1);
      }
      return Array.from(counts.entries()).map(([order_status_id, count]) => ({
        order_status_id,
        _count: { order_id: count },
      }));
    },
    aggregate: async ({ where }: any) => {
      const filtered = this.orders
        .map((o) => this.hydrateOrder(o))
        .filter((o) => o.order_status.status_name !== where.order_status.status_name.not);
      const sum = filtered.reduce(
        (acc, o) => acc + Number(o.total_amount.toString()),
        0,
      );
      return {
        _sum: { total_amount: new Prisma.Decimal(sum.toFixed(2)) },
        _count: { order_id: filtered.length },
      };
    },
  };

  orderItem = {
    findMany: async ({ where }: any) =>
      this.orderItems.filter((i) => i.order_id === where.order_id),
  };

  orderStatusHistory = {
    findMany: async ({ where }: any) =>
      this.orderStatusHistoryRows
        .filter((h) => h.order_id === where.order_id)
        .map((h) => {
          const changer = this.hydrateUser(
            this.users.find((u) => u.user_id === h.changed_by),
          );
          return {
            ...h,
            order_status: this.orderStatuses.find(
              (s) => s.order_status_id === h.order_status_id,
            ),
            changer: changer
              ? {
                  user_id: changer.user_id,
                  first_name: changer.first_name,
                  last_name: changer.last_name,
                  role: { role_name: changer.role.role_name },
                }
              : null,
          };
        }),
    create: async ({ data }: any) => {
      const entry = {
        status_history_id: ++this.seq.history,
        ...data,
        created_at: new Date(),
      };
      this.orderStatusHistoryRows.push(entry);
      return entry;
    },
  };

  payment = {
    create: async ({ data }: any) => {
      const p = {
        payment_id: ++this.seq.payment,
        ...data,
        paid_at: null,
        created_at: new Date(),
      };
      this.payments.push(p);
      return {
        ...p,
        payment_method: this.paymentMethods.find(
          (m) => m.payment_method_id === p.payment_method_id,
        ),
        payment_status: this.paymentStatuses.find(
          (s) => s.payment_status_id === p.payment_status_id,
        ),
      };
    },
    findUnique: async ({ where }: any) => {
      const p = this.payments.find((pay) => pay.payment_id === where.payment_id);
      if (!p) return null;
      return {
        ...p,
        payment_status: this.paymentStatuses.find(
          (s) => s.payment_status_id === p.payment_status_id,
        ),
      };
    },
    update: async ({ where, data }: any) => {
      const idx = this.payments.findIndex(
        (p) => p.payment_id === where.payment_id,
      );
      this.payments[idx] = { ...this.payments[idx], ...data };
      const p = this.payments[idx];
      const ord = this.orders.find((o) => o.order_id === p.order_id);
      return {
        ...p,
        payment_method: this.paymentMethods.find(
          (m) => m.payment_method_id === p.payment_method_id,
        ),
        payment_status: this.paymentStatuses.find(
          (s) => s.payment_status_id === p.payment_status_id,
        ),
        order: ord
          ? { order_id: ord.order_id, order_number: ord.order_number }
          : null,
      };
    },
    aggregate: async ({ where }: any) => {
      const filtered = this.payments.filter((p) => {
        const st = this.paymentStatuses.find(
          (s) => s.payment_status_id === p.payment_status_id,
        );
        return st?.status_name === where.payment_status.status_name;
      });
      const sum = filtered.reduce(
        (acc, p) => acc + Number(p.amount.toString()),
        0,
      );
      return { _sum: { amount: new Prisma.Decimal(sum.toFixed(2)) } };
    },
  };

  inventoryMovement = {
    findMany: async ({ where = {}, skip = 0, take = 20 }: any) => {
      let res = this.inventoryMovements;
      if (where.product_id !== undefined) {
        res = res.filter((m) => m.product_id === where.product_id);
      }
      if (where.movement_type) {
        res = res.filter((m) => m.movement_type === where.movement_type);
      }
      return res.slice(skip, skip + take).map((m) => ({
        ...m,
        product: this.products.find((p) => p.product_id === m.product_id),
        order: m.order_id
          ? this.orders.find((o) => o.order_id === m.order_id)
          : null,
        creator: this.users.find((u) => u.user_id === m.created_by),
      }));
    },
    count: async () => this.inventoryMovements.length,
    create: async ({ data }: any) => {
      const m = {
        movement_id: ++this.seq.movement,
        ...data,
        created_at: new Date(),
      };
      this.inventoryMovements.push(m);
      return m;
    },
    createMany: async ({ data }: any) => {
      for (const row of data) {
        this.inventoryMovements.push({
          movement_id: ++this.seq.movement,
          ...row,
          created_at: new Date(),
        });
      }
      return { count: data.length };
    },
  };
}
