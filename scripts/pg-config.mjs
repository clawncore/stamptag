export function postgresClientConfig(connectionString) {
  const config = { connectionString };
  if (/supabase\.(co|com)/i.test(connectionString)) {
    config.ssl = { rejectUnauthorized: false };
  }
  return config;
}

export function withDatabaseSsl(connectionString) {
  if (!/supabase\.(co|com)/i.test(connectionString) || /[?&]sslmode=/.test(connectionString)) {
    return connectionString;
  }
  return `${connectionString}${connectionString.includes("?") ? "&" : "?"}sslmode=require`;
}
