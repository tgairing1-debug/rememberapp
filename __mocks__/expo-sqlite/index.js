const mockDb = {
  execSync: jest.fn(),
  runSync: jest.fn(),
  getAllSync: jest.fn(() => []),
  getFirstSync: jest.fn(() => null),
};

module.exports = {
  openDatabaseSync: jest.fn(() => mockDb),
};
