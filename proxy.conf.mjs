function service(prefix, target) {
  return { target, changeOrigin: true, rewrite: path => path.slice(prefix.length) };
}

export default {
  '/api/assistant/**': service('/api/assistant', process.env.SHOPNEST_ASSISTANT_URL || 'http://127.0.0.1:8086'),
  '/api/catalog/**': service('/api/catalog', process.env.SHOPNEST_CATALOG_URL || 'http://127.0.0.1:8080'),
  '/api/auth/**': service('/api/auth', process.env.SHOPNEST_AUTH_URL || 'http://127.0.0.1:8081'),
};
