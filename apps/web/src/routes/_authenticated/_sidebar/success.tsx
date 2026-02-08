import { createFileRoute } from "@tanstack/react-router";
import z from "zod";

export const Route = createFileRoute("/_authenticated/_sidebar/success")({
  component: SuccessPage,
  validateSearch: z.object({
    checkout_id: z.string().optional(),
  }),
});

function SuccessPage() {
  const { checkout_id } = Route.useSearch();

  return (
    <div className="container mx-auto px-4 py-8">
      <h1>Payment Successful!</h1>
      {checkout_id && <p>Checkout ID: {checkout_id}</p>}
    </div>
  );
}
