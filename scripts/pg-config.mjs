function isSupabaseUrl(connectionString) {
  return /supabase\.(co|com)/i.test(connectionString);
}

function withoutSslMode(connectionString) {
  const url = new URL(connectionString);
  url.searchParams.delete("sslmode");
  url.searchParams.delete("uselibpqcompat");
  return url.toString();
}

export function postgresClientConfig(connectionString) {
  if (!isSupabaseUrl(connectionString)) {
    return { connectionString };
  }
  return {
    connectionString: withoutSslMode(connectionString),
    ssl: { rejectUnauthorized: false },
  };
}

export function withDatabaseSsl(connectionString) {
  if (!isSupabaseUrl(connectionString) || /[?&]sslmode=/.test(connectionString)) {
    return connectionString;
  }
  return `${connectionString}${connectionString.includes("?") ? "&" : "?"}sslmode=require`;
}
