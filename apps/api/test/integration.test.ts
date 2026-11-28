/// <reference types="bun" />
import { describe, it, expect, beforeAll, afterAll } from "bun:test";
import { app } from "../src/index.js";
import type { Server } from "http";

describe("StackForge API Integration", () => {
  let server: Server;
  const PORT = 3005; // Use a different port for testing
  const baseUrl = `http://localhost:${PORT}`;

  beforeAll(() => {
    // Start the exported Express app
    server = app.listen(PORT);
  });

  afterAll(() => {
    server.close();
  });

  it("should fail validation for empty prompt", async () => {
    const res = await fetch(`${baseUrl}/api/generate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ prompt: "tiny" }),
    });
    expect(res.status).toBe(422);
    const json = await res.json();
    expect(json.error).toBe("Validation failed");
  });

  it("should reject a whitespace-padded prompt that is too short after trimming", async () => {
    const res = await fetch(`${baseUrl}/api/generate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ prompt: "   tiny      " }),
    });
    expect(res.status).toBe(422);
  });

  it("should return runtime provider status", async () => {
    const res = await fetch(`${baseUrl}/api/runtime`);
    expect([200, 503]).toContain(res.status);

    const data = await res.json();
    expect(["openrouter", "mock"]).toContain(data.provider);
    expect(typeof data.ready).toBe("boolean");
  });

  it("should create a job and return 202 accepted", async () => {
    const res = await fetch(`${baseUrl}/api/generate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        prompt: "Build a blog with Next.js and Postgres",
        projectName: "next-blog",
      }),
    });
    
    expect(res.status).toBe(202);
    const data = await res.json();
    
    expect(data.jobId).toBeDefined();
    expect(data.status).toBe("queued");
    expect(data.projectName).toBe("next-blog");
    expect(data.streamUrl).toBe(`/api/stream/${data.jobId}`);
    
    // Check job store via GET
    const jobRes = await fetch(`${baseUrl}/api/jobs/${data.jobId}`);
    expect(jobRes.status).toBe(200);
    const jobData = await jobRes.json();
    expect(jobData.id).toBe(data.jobId);
    expect(["queued", "running", "completed", "failed"]).toContain(jobData.status);
    expect(jobData.tokenUsage).toBeDefined();
    expect(typeof jobData.tokenUsage.totalTokens).toBe("number");

    const jobsRes = await fetch(`${baseUrl}/api/jobs`);
    expect(jobsRes.status).toBe(200);
    const jobsData = await jobsRes.json();
    expect(Array.isArray(jobsData.jobs)).toBe(true);
    const createdJob = jobsData.jobs.find((job: { id: string }) => job.id === data.jobId);
    expect(createdJob).toBeDefined();
    expect(createdJob.tokenUsage).toBeDefined();
    expect(typeof createdJob.tokenUsage.totalTokens).toBe("number");
  });
});
