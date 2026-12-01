process.env.NODE_ENV = 'test';
process.env.DATABASE_URL = 'mysql://root:pass@localhost:3306/campuscart';
process.env.JWT_SECRET = 'test-secret-key-at-least-32-characters-long';
process.env.JWT_EXPIRES_IN = '1h';
process.env.THROTTLE_LIMIT = '1000';
