import './setup-env';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import * as request from 'supertest';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/prisma/prisma.service';
import { InMemoryPrismaService } from './in-memory-prisma';

describe('CampusCart API (e2e)', () => {
  let app: INestApplication;
  let prisma: InMemoryPrismaService;
  let adminToken: string;
  let customerToken: string;
  let secondCustomerToken: string;

  beforeAll(async () => {
    process.env.DATABASE_URL = 'mysql://root:pass@localhost:3306/campuscart';
    process.env.JWT_SECRET = 'test-secret-key-at-least-32-characters-long';
    process.env.JWT_EXPIRES_IN = '1h';
    process.env.THROTTLE_LIMIT = '1000';

    prisma = new InMemoryPrismaService();
    await prisma.initSeed();

    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(PrismaService)
      .useValue(prisma)
      .compile();

    app = moduleFixture.createNestApplication();
    app.setGlobalPrefix('api');
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
        transformOptions: { enableImplicitConversion: false },
      }),
    );
    await app.init();
  });

  afterAll(async () => {
    if (app) {
      await app.close();
    }
  });

  it('rejects unauthenticated access to protected routes with 401 format', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/users/me')
      .expect(401);

    expect(res.body).toEqual({
      success: false,
      statusCode: 401,
      error: 'Unauthorized',
      message: 'Access token is missing or invalid',
    });
  });

  it('registers two customers and logs in admin', async () => {
    const reg1 = await request(app.getHttpServer())
      .post('/api/auth/register')
      .send({
        first_name: 'Jason Clark',
        last_name: 'Anderson',
        email: 'jason.anderson@example.com',
        password: 'Customer@123456',
      })
      .expect(201);

    expect(reg1.body.success).toBe(true);
    expect(reg1.body.data.user.role).toBe('customer');
    customerToken = reg1.body.data.access_token;

    const reg2 = await request(app.getHttpServer())
      .post('/api/auth/register')
      .send({
        first_name: 'Maya',
        last_name: 'Santos',
        email: 'maya.santos@example.com',
        password: 'Customer@123456',
      })
      .expect(201);

    secondCustomerToken = reg2.body.data.access_token;

    const adminLogin = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({
        email: 'admin@campuscart.example.com',
        password: 'Admin@123456',
      })
      .expect(200);

    expect(adminLogin.body.data.user.role).toBe('admin');
    adminToken = adminLogin.body.data.access_token;
  });

  it('enforces RBAC: customer cannot create categories or view admin dashboard (403)', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/categories')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ category_name: 'School Supplies' })
      .expect(403);

    expect(res.body).toEqual({
      success: false,
      statusCode: 403,
      error: 'Forbidden',
      message: 'You do not have permission to perform this action',
    });

    await request(app.getHttpServer())
      .get('/api/admin/dashboard')
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(403);
  });

  it('allows admin to create category, product, and image, and public to browse them', async () => {
    const catRes = await request(app.getHttpServer())
      .post('/api/categories')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        category_name: 'School Supplies',
        description: 'Notebooks and pens',
      })
      .expect(201);

    const categoryId = catRes.body.data.category_id;

    const prodRes = await request(app.getHttpServer())
      .post('/api/products')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        category_id: categoryId,
        sku: 'CC-SUP-001',
        product_name: 'Spiral Notebook A5',
        price: 85,
        stock_quantity: 10,
      })
      .expect(201);

    const productId = prodRes.body.data.product_id;
    expect(prodRes.body.data.stock_quantity).toBe(10);

    await request(app.getHttpServer())
      .post(`/api/products/${productId}/images`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        image_url: 'https://cdn.campuscart.example.com/notebook.jpg',
        is_primary: true,
      })
      .expect(201);

    const publicCatalog = await request(app.getHttpServer())
      .get('/api/products')
      .expect(200);

    expect(publicCatalog.body.data.items).toHaveLength(1);
    expect(publicCatalog.body.data.items[0].images).toHaveLength(1);
  });

  it('validates bad payloads and rejects non-whitelisted fields', async () => {
    await request(app.getHttpServer())
      .post('/api/products')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        category_id: 1,
        sku: 'BAD-SKU',
        product_name: 'Invalid Price Item',
        price: -10,
      })
      .expect(400);

    await request(app.getHttpServer())
      .post('/api/auth/register')
      .send({
        first_name: 'Hacker',
        last_name: 'User',
        email: 'hacker@example.com',
        password: 'Password123!',
        role_id: 2,
      })
      .expect(400);
  });

  it('completes full customer address, cart, checkout, payment, and admin fulfillment flow with ownership isolation', async () => {
    // 1. Add delivery address
    const addrRes = await request(app.getHttpServer())
      .post('/api/addresses')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        address_label: 'Dorm',
        recipient_name: 'Jason Clark Anderson',
        phone_number: '+639171234567',
        address_line: 'Room 204, Campus Dorm',
        city: 'Butuan City',
        province: 'Agusan del Norte',
      })
      .expect(201);

    const addressId = addrRes.body.data.address_id;

    // 2. Add product to cart
    const cartRes = await request(app.getHttpServer())
      .post('/api/cart/items')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ product_id: 1, quantity: 3 })
      .expect(201);

    expect(cartRes.body.data.subtotal).toBe(255);

    // 3. Checkout
    const orderRes = await request(app.getHttpServer())
      .post('/api/orders')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ address_id: addressId })
      .expect(201);

    const orderId = orderRes.body.data.order_id;
    expect(orderRes.body.data.subtotal).toBe(255);
    expect(orderRes.body.data.shipping_fee).toBe(50);
    expect(orderRes.body.data.total_amount).toBe(305);
    expect(orderRes.body.data.order_status.status_name).toBe('pending');

    // Product stock should have decreased from 10 to 7
    const prodAfterCheckout = await request(app.getHttpServer())
      .get('/api/products/1')
      .expect(200);
    expect(prodAfterCheckout.body.data.stock_quantity).toBe(7);

    // 4. Second customer cannot view first customer's order (IDOR protection)
    await request(app.getHttpServer())
      .get(`/api/orders/${orderId}`)
      .set('Authorization', `Bearer ${secondCustomerToken}`)
      .expect(404);

    // 5. Customer records GCash payment
    const payRes = await request(app.getHttpServer())
      .post(`/api/orders/${orderId}/payment`)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        payment_method: 'gcash',
        payment_reference: 'GCASH-20261201-555123',
      })
      .expect(201);

    const paymentId = payRes.body.data.payment_id;
    expect(payRes.body.data.amount).toBe(305);
    expect(payRes.body.data.payment_status.status_name).toBe('pending');

    // 6. Admin marks payment paid and confirms order
    const paidRes = await request(app.getHttpServer())
      .patch(`/api/payments/${paymentId}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status_name: 'paid' })
      .expect(200);
    expect(paidRes.body.data.payment_status.status_name).toBe('paid');
    expect(paidRes.body.data.paid_at).toBeTruthy();

    await request(app.getHttpServer())
      .patch(`/api/orders/${orderId}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status_name: 'confirmed', remarks: 'GCash verified' })
      .expect(200);

    // 7. Customer cannot cancel once order is confirmed
    await request(app.getHttpServer())
      .post(`/api/orders/${orderId}/cancel`)
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(400);

    // 8. Check order history & admin dashboard
    const historyRes = await request(app.getHttpServer())
      .get(`/api/orders/${orderId}/history`)
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(200);
    expect(historyRes.body.data.history).toHaveLength(2);

    const dashRes = await request(app.getHttpServer())
      .get('/api/admin/dashboard')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(dashRes.body.data.sales.gross_sales).toBe(305);
    expect(dashRes.body.data.sales.confirmed_paid_revenue).toBe(305);
    expect(dashRes.body.data.low_stock_products).toHaveLength(1);
  });

  it('restores stock when customer cancels a pending order', async () => {
    await request(app.getHttpServer())
      .post('/api/cart/items')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ product_id: 1, quantity: 2 })
      .expect(201);

    const orderRes = await request(app.getHttpServer())
      .post('/api/orders')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({})
      .expect(201);

    const orderId = orderRes.body.data.order_id;

    // Stock went 7 -> 5
    let prod = await request(app.getHttpServer()).get('/api/products/1').expect(200);
    expect(prod.body.data.stock_quantity).toBe(5);

    // Customer cancels pending order
    const cancelRes = await request(app.getHttpServer())
      .post(`/api/orders/${orderId}/cancel`)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ remarks: 'Changed mind' })
      .expect(200);
    expect(cancelRes.body.data.order_status.status_name).toBe('cancelled');

    // Stock restored 5 -> 7
    prod = await request(app.getHttpServer()).get('/api/products/1').expect(200);
    expect(prod.body.data.stock_quantity).toBe(7);
  });
});
