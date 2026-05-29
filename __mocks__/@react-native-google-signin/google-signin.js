const GoogleSignin = {
  configure: jest.fn(),
  signIn: jest.fn(),
  signOut: jest.fn(),
  hasPreviousSignIn: jest.fn(() => false),
  getTokens: jest.fn(() => Promise.resolve({ accessToken: 'mock-token', idToken: 'mock-id-token' })),
  getCurrentUser: jest.fn(() => null),
};

module.exports = { GoogleSignin };
