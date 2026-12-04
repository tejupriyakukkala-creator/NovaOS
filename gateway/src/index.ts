import path from "node:path";
import dotenv from "dotenv";
import { createGatewayApp } from "./app.js";

dotenv.config({ path: path.resolve(process.cwd(), ".env") });
dotenv.config({ path: path.resolve(process.cwd(), "../.env") });

const port = Number(process.env.GATEWAY_PORT || process.env.PORT || 4000);
const backendUrl = process.env.BACKEND_URL || "http://127.0.0.1:8000";
const jwtSecret = process.env.JWT_SECRET || "novaos-local-dev-jwt-secret-key-2026-secure";
const internalServiceSecret =
  process.env.INTERNAL_SERVICE_SECRET || "novaos-internal-gateway-backend-secret-2026";
const corsOrigin = process.env.CORS_ORIGIN || "*";

const app = createGatewayApp({
  backendUrl,
  jwtSecret,
  internalServiceSecret,
  corsOrigin,
});

app.listen(port, () => {
  console.info(`NovaOS API Gateway listening on http://localhost:${port} -> ${backendUrl}`);
});

