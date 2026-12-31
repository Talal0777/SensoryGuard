module.exports = {
  testEnvironment: 'node',
  testTimeout: 20000,
  globalSetup: './server.js',
  globalTeardown: './stopServer.js',
};
