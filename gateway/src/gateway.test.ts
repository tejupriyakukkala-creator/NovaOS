import jwt from "jsonwebtoken";
import request from "supertest";
import { describe, expect, it, vi } from "vitest";
import { createGatewayApp } from "./app.js";

const SECRET = "test-gateway-jwt-secret";
const INTERNAL = "test-internal-secret";

describe("NovaOS API Gateway", () => {
  it("blocks unauthenticated protected requests with 401", async () => {
    const app = createGatewayApp({
      backendUrl: "http://mock-backend:8000",
      jwtSecret: SECRET,
      internalServiceSecret: INTERNAL,
      corsOrigin: "*",
    });
    const res = await request(app).get("/api/tasks");
    expect(res.status).toBe(401);
  });

  it("validates request payloads with Zod before proxying", async () => {
    const mockFetch = vi.fn();
    const app = createGatewayApp({
      backendUrl: "http://mock-backend:8000",
      jwtSecret: SECRET,
      internalServiceSecret: INTERNAL,
      corsOrigin: "*",
      fetchImpl: mockFetch as unknown as typeof fetch,
    });
    const token = jwt.sign({ sub: "user-1", email: "a@b.com" }, SECRET);

    const bad = await request(app)
      .post("/api/assistant/command")
      .set("Authorization", `Bearer ${token}`)
      .send({ command: "x" });
    expect(bad.status).toBe(400);
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it("forwards valid authenticated request with internal service signature", async () => {
    const mockFetch = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ tasks: [] }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      })
    );
    const app = createGatewayApp({
      backendUrl: "http://mock-backend:8000",
      jwtSecret: SECRET,
      internalServiceSecret: INTERNAL,
      corsOrigin: "*",
      fetchImpl: mockFetch as unknown as typeof fetch,
    });
    const token = jwt.sign({ sub: "user-1", email: "a@b.com" }, SECRET);

    const res = await request(app)
      .get("/api/tasks")
      .set("Authorization", `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ tasks: [] });
    expect(mockFetch).toHaveBeenCalledTimes(1);
    const [, init] = mockFetch.mock.calls[0];
    expect((init.headers as Record<string, string>)["X-Internal-Service-Key"]).toBe(INTERNAL);
    expect((init.headers as Record<string, string>)["X-User-Id"]).toBe("user-1");
  });
});

