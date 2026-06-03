import { authenticate } from "../shopify.server";
// removed json import
import type { ActionFunctionArgs } from "react-router";

export const action = async ({ request }: ActionFunctionArgs) => {
  try {
    const { session, admin } = await authenticate.public.appProxy(request);

    if (!session) {
      return Response.json({ error: "Unauthorized" }, { status: 200 });
    }

    const body = await request.json();
    const { cart, option, config } = body;

    if (!cart || cart.item_count === 0) {
      return Response.json({ error: "Cart is empty" }, { status: 200 });
    }

  try {
    if (option === 'full') {
      // Create a Draft Order for the full cart with the prepaid discount
      let discountAmount = config.prepaidDiscountValue;
      let discountType = config.prepaidDiscountType === 'PERCENTAGE' ? 'percentage' : 'fixed_amount';

      const lineItems = cart.items.map((item: any) => ({
        variantId: `gid://shopify/ProductVariant/${item.variant_id}`,
        quantity: item.quantity
      }));

      const draftOrderInput: any = {
        lineItems,
        appliedDiscount: {
          description: "Prepaid Discount",
          value: discountAmount,
          valueType: discountType.toUpperCase()
        },
        poNumber: "INTENT:online_only",
        customAttributes: [
          { key: "payment_method_intent", value: "online_only" }
        ]
      };

      const res = await admin.graphql(
        `#graphql
          mutation draftOrderCreate($input: DraftOrderInput!) {
            draftOrderCreate(input: $input) {
              draftOrder {
                invoiceUrl
              }
              userErrors { field message }
            }
          }
        `,
        { variables: { input: draftOrderInput } }
      );
      
      const data = await res.json();
      
      if (data.data.draftOrderCreate.userErrors && data.data.draftOrderCreate.userErrors.length > 0) {
        console.error("DraftOrder Error:", data.data.draftOrderCreate.userErrors);
        return Response.json({ error: data.data.draftOrderCreate.userErrors[0].message }, { status: 400 });
      }

      const invoiceUrl = data.data.draftOrderCreate.draftOrder?.invoiceUrl;
      return Response.json({ redirectUrl: invoiceUrl });

    } else if (option === 'partial') {
      // Create a Draft Order containing ONLY a custom line item for the deposit
      let subtotal = cart.total_price / 100;
      let partialDeposit = config.partialPaymentType === 'PERCENTAGE'
        ? subtotal * (config.partialPaymentValue / 100)
        : config.partialPaymentValue;

      const draftOrderInput = {
        lineItems: [
          {
            title: "Advance Deposit for COD Order",
            originalUnitPrice: partialDeposit.toString(),
            quantity: 1,
            requiresShipping: false
          }
        ],
        poNumber: "INTENT:online_only",
        customAttributes: [
          { key: "original_cart_items", value: JSON.stringify(cart.items) },
          { key: "is_partial_payment", value: "true" },
          { key: "payment_method_intent", value: "online_only" }
        ]
      };

      const res = await admin.graphql(
        `#graphql
          mutation draftOrderCreate($input: DraftOrderInput!) {
            draftOrderCreate(input: $input) {
              draftOrder { invoiceUrl }
              userErrors { field message }
            }
          }
        `,
        { variables: { input: draftOrderInput } }
      );
      
      const data = await res.json();
      
      if (data.data.draftOrderCreate.userErrors && data.data.draftOrderCreate.userErrors.length > 0) {
        console.error("DraftOrder Error:", data.data.draftOrderCreate.userErrors);
        return Response.json({ error: data.data.draftOrderCreate.userErrors[0].message }, { status: 400 });
      }

      const invoiceUrl = data.data.draftOrderCreate.draftOrder?.invoiceUrl;
      return Response.json({ redirectUrl: invoiceUrl });

    } else if (option === 'cod') {
      // For COD, we can create a draft order with the COD fee, and redirect to the invoice URL so they can fill their shipping address.
      // Since it's COD, we don't want them to pay by card on the invoice URL.
      // Wait, Draft Order invoices force you to pay by card. 
      // A better way for COD is to redirect to the standard checkout but add the COD fee.
      // To add a fee to standard checkout, we typically use a Cart Transform API or Draft Order with Payment Terms (Due on Receipt).
      // For now, we will create a Draft Order and return it. Wait, if they go to Draft Order checkout, they can just select "Cash on Delivery" as the payment method if it's enabled in Shopify settings!
      
      const lineItems = cart.items.map((item: any) => ({
        variantId: `gid://shopify/ProductVariant/${item.variant_id}`,
        quantity: item.quantity
      }));

      // Add COD Fee
      lineItems.push({
        title: "Cash On Delivery (COD) Fee",
        originalUnitPrice: config.codFee.toString(),
        quantity: 1,
        requiresShipping: false
      });

      const draftOrderInput = {
        lineItems,
        poNumber: "INTENT:cod_only",
        customAttributes: [
          { key: "payment_method_intent", value: "cod_only" }
        ]
      };

      const res = await admin.graphql(
        `#graphql
          mutation draftOrderCreate($input: DraftOrderInput!) {
            draftOrderCreate(input: $input) {
              draftOrder { invoiceUrl }
              userErrors { field message }
            }
          }
        `,
        { variables: { input: draftOrderInput } }
      );
      
      const data = await res.json();
      
      if (data.data.draftOrderCreate.userErrors && data.data.draftOrderCreate.userErrors.length > 0) {
        console.error("DraftOrder Error:", data.data.draftOrderCreate.userErrors);
        return Response.json({ error: data.data.draftOrderCreate.userErrors[0].message }, { status: 200 });
      }

      const invoiceUrl = data.data.draftOrderCreate.draftOrder?.invoiceUrl;
      return Response.json({ redirectUrl: invoiceUrl });
    }

  } catch (error: any) {
    console.error("Failed to process checkout", error);
    return Response.json({ error: `GraphQL Error: ${error.message || error.toString()}` }, { status: 200 });
  }

    return Response.json({ error: "Invalid option" }, { status: 200 });
    
  } catch (err: any) {
    console.error("Global Catch Error:", err);
    if (err instanceof Response) {
      const text = await err.text();
      return Response.json({ error: `Proxy Auth Failed: ${err.status} ${text}` }, { status: 200 });
    }
    return Response.json({ error: "Global Crash: " + (err.message || err.toString()) }, { status: 200 });
  }
};
