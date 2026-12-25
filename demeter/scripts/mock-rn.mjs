export async function resolve(specifier, context, nextResolve) {
  if (specifier === 'react-native') {
    return { url: new URL('./rn-stub.mjs', import.meta.url).href, shortCircuit: true };
  }
  if (specifier === '@react-native-async-storage/async-storage') {
    return { url: new URL('./async-storage-stub.mjs', import.meta.url).href, shortCircuit: true };
  }
  if (specifier === 'expo-secure-store') {
    return { url: new URL('./secure-store-stub.mjs', import.meta.url).href, shortCircuit: true };
  }
  return nextResolve(specifier, context);
}
