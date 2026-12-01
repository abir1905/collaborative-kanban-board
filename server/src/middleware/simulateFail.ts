import type { NextFunction, Request, Response } from "express";

/**
 * Middleware to simulate transient server failures for optimistic rollback testing.
 * Triggers HTTP 500 when `x-simulate-fail: true` header or `?fail=true` query param is present.
 */
export function simulateFailMiddleware(
  req: Request,
  res: Response,
  next: NextFunction,
): void {
  const headerFlag = req.get("x-simulate-fail")?.toLowerCase() === "true";
  const queryFlag = req.query.fail === "true";

  if (headerFlag || queryFlag) {
    res.status(500).json({ error: "Simulated server failure" });
    return;
  }

  next();
}
