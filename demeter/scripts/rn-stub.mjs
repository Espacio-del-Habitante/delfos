export const Platform = { OS: 'web' };
export const AppState = {
  addEventListener() {
    return { remove() {} };
  },
};
export default { Platform, AppState };
