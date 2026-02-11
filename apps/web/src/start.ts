import { createStart } from "@tanstack/react-start";
import { securityMiddleware } from "./middleware/security";

export const startInstance = createStart(() => {
  return {
    requestMiddleware: [securityMiddleware],
  };
});
