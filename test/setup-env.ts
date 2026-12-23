// The e2e tests' whole environment. jest-e2e.json's `setupFiles` runs this before each test file, so before
// AppModule is imported, when ConfigModule reads the environment. With NODE_ENV=test, the app ignores .env,
// which holds a developer's own values and, once the project is linked, Observe's keys.
process.env.NODE_ENV = 'test';
process.env.DATABASE_URL =
  'postgres://bookstore:bookstore@localhost:5433/bookstore';
delete process.env.PORT;
delete process.env.OBSERVE_APP_KEY;
delete process.env.OBSERVE_APP_SECRET;
// Should a test ever switch Observe on, it has nowhere to send to.
process.env.OBSERVE_ENDPOINT = 'http://127.0.0.1:9';
