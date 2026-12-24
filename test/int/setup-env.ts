// The integration tests' environment, set before each test file as the e2e tests' is, except that the
// database and Redis are the containers test/int/global-setup.ts started, which set their URLs.
process.env.NODE_ENV = 'test';
delete process.env.PORT;
delete process.env.OBSERVE_APP_KEY;
delete process.env.OBSERVE_APP_SECRET;
process.env.OBSERVE_ENDPOINT = 'http://127.0.0.1:9';
