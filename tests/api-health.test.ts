import test from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";

test("health reports unavailable when MongoDB is disconnected", async () => {
    process.env.PORT = "4000";
    process.env.MONGODB_URI = "mongodb://127.0.0.1:27017/test";
    process.env.JWT_SECRET = "test-only-secret-at-least-32-bytes-long";
    process.env.ALLOWED_ORIGINS = "";
    const { default: app } = await import("../src/app");
    const server = app.listen(0, "127.0.0.1");
    try {
        await once(server, "listening");
        const address = server.address();
        assert.ok(address && typeof address !== "string");
        const response = await fetch(`http://127.0.0.1:${address.port}/health`);
        assert.equal(response.status, 503);
        assert.deepEqual(await response.json(), { status: "unavailable", database: "disconnected" });
    } finally {
        const closed = once(server, "close");
        server.close();
        await closed;
    }
});