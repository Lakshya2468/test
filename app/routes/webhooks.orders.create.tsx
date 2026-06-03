import type { ActionFunctionArgs } from "react-router";
import { authenticate } from "../shopify.server";

export const action = async ({ request }: ActionFunctionArgs) => {
  const { topic, admin, payload, session } = await authenticate.webhook(request);

  if (topic !== "orders/create") {
    return new Response("Unhandled webhook topic", { status: 404 });
  }

  // Check if this order is a "Partial Payment" dummy order
  const customAttributes = payload.note_attributes || [];
  const isPartialPayment = customAttributes.find((attr: any) => attr.name === "is_partial_payment" && attr.value === "true");

  if (isPartialPayment) {
    const originalCartItemsAttr = customAttributes.find((attr: any) => attr.name === "original_cart_items");
    
    if (originalCartItemsAttr) {
      try {
        const originalItems = JSON.parse(originalCartItemsAttr.value);
        
        // Build the line items for the REAL order
        const lineItems = originalItems.map((item: any) => ({
          variantId: `gid://shopify/ProductVariant/${item.variant_id}`,
          quantity: item.quantity
        }));

        // We can create the real order via draft orders API and complete it as pending
        // Or we can use the orderCreate GraphQL mutation (requires write_orders scope)
        // Note: orderCreate is being deprecated in favor of Draft Orders.
        // It's safer to create a Draft Order and complete it.
        
        const draftOrderInput = {
          lineItems,
          tags: ["Partial_Payment_Completed"],
          note: `Completed COD order. Deposit paid on Order ID: ${payload.id}`
        };

        const res = await admin.graphql(
          `#graphql
            mutation draftOrderCreate($input: DraftOrderInput!) {
              draftOrderCreate(input: $input) {
                draftOrder {
                  id
                }
                userErrors { field message }
              }
            }
          `,
          { variables: { input: draftOrderInput } }
        );

        const data = await res.json();
        const draftOrderId = data.data.draftOrderCreate.draftOrder.id;

        // Complete the draft order as pending payment
        await admin.graphql(
          `#graphql
            mutation draftOrderComplete($id: ID!, $paymentPending: Boolean!) {
              draftOrderComplete(id: $id, paymentPending: $paymentPending) {
                draftOrder { id }
              }
            }
          `,
          { variables: { id: draftOrderId, paymentPending: true } }
        );

        // Optional: archive/cancel the original dummy order so it doesn't mess up fulfillment stats.
        // Doing this via REST or GraphQL orderCancel.
        await admin.graphql(
          `#graphql
            mutation orderCancel($orderId: ID!) {
              orderCancel(orderId: $orderId, reason: OTHER) {
                order { id }
              }
            }
          `,
          { variables: { orderId: `gid://shopify/Order/${payload.id}` } }
        );
        
      } catch (e) {
        console.error("Error processing partial payment webhook", e);
      }
    }
  }

  return new Response("OK", { status: 200 });
};
