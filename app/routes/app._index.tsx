import {
  Page,
  Layout,
  Card,
  BlockStack,
  Text,
  TextField,
  Select,
  Button,
  InlineStack,
  Banner,
} from "@shopify/polaris";
import type { ActionFunctionArgs, LoaderFunctionArgs } from "react-router";
import { useActionData, useLoaderData, useSubmit, useNavigation } from "react-router";
import { authenticate } from "../shopify.server";
import prisma from "../db.server";
import { useState, useCallback, useEffect } from "react";
import polarisStyles from "@shopify/polaris/build/esm/styles.css?url";

export const links = () => [{ rel: "stylesheet", href: polarisStyles }];

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { admin, session } = await authenticate.admin(request);
  let activationError = null;
  let activationSuccess = false;

  // Auto-activate the Payment Customization function if it exists
  try {
    const res = await admin.graphql(`
      query {
        shopifyFunctions(first: 10) {
          nodes {
            id
            title
            apiType
          }
        }
        paymentCustomizations(first: 10) {
          nodes {
            id
            functionId
          }
        }
      }
    `);
    const data = await res.json();
    const functions = data.data.shopifyFunctions.nodes;
    const activeCustomizations = data.data.paymentCustomizations.nodes;

    const paymentFunction = functions.find((f: any) => f.title === "hide-payment-methods" || f.apiType === "payment_customization");

    if (paymentFunction) {
      const isAlreadyActive = activeCustomizations.some((c: any) => c.functionId === paymentFunction.id);
      if (!isAlreadyActive) {
        const createRes = await admin.graphql(`
          mutation {
            paymentCustomizationCreate(paymentCustomization: {
              functionId: "${paymentFunction.id}",
              title: "Hide Payment Methods (COD King)",
              enabled: true
            }) {
              userErrors {
                message
              }
            }
          }
        `);
        const createData = await createRes.json();
        
        if (createData.data?.paymentCustomizationCreate?.userErrors?.length > 0) {
          activationError = createData.data.paymentCustomizationCreate.userErrors[0].message;
        } else {
          activationSuccess = true;
        }
      }
    }
  } catch (err: any) {
    console.error("Failed to auto-activate function", err);
    activationError = err.message || err.toString();
  }

  let config = await prisma.appConfiguration.findUnique({
    where: { shop: session.shop },
  });

  if (!config) {
    config = await prisma.appConfiguration.create({
      data: {
        shop: session.shop,
        prepaidDiscountType: "PERCENTAGE",
        prepaidDiscountValue: 10.0,
        partialPaymentType: "PERCENTAGE",
        partialPaymentValue: 10.0,
        codFee: 99.0,
      },
    });
  }

  return { config, activationError, activationSuccess };
};

export const action = async ({ request }: ActionFunctionArgs) => {
  const { session } = await authenticate.admin(request);
  const formData = await request.formData();

  const prepaidDiscountType = formData.get("prepaidDiscountType") as String;
  const prepaidDiscountValue = parseFloat(formData.get("prepaidDiscountValue") as string);
  const partialPaymentType = formData.get("partialPaymentType") as String;
  const partialPaymentValue = parseFloat(formData.get("partialPaymentValue") as string);
  const codFee = parseFloat(formData.get("codFee") as string);

  await prisma.appConfiguration.upsert({
    where: { shop: session.shop },
    create: {
      shop: session.shop,
      prepaidDiscountType: prepaidDiscountType as string,
      prepaidDiscountValue,
      partialPaymentType: partialPaymentType as string,
      partialPaymentValue,
      codFee,
    },
    update: {
      prepaidDiscountType: prepaidDiscountType as string,
      prepaidDiscountValue,
      partialPaymentType: partialPaymentType as string,
      partialPaymentValue,
      codFee,
    },
  });

  const { admin } = await authenticate.admin(request);
  const configJson = JSON.stringify({
    prepaidDiscountType,
    prepaidDiscountValue,
    partialPaymentType,
    partialPaymentValue,
    codFee
  });

  const shopQuery = await admin.graphql(`query { shop { id } }`);
  const shopQueryJson = await shopQuery.json();
  const shopId = shopQueryJson.data.shop.id;

  await admin.graphql(
    `#graphql
      mutation metafieldsSet($metafields: [MetafieldsSetInput!]!) {
        metafieldsSet(metafields: $metafields) {
          metafields {
            id
          }
          userErrors {
            field
            message
          }
        }
      }
    `,
    {
      variables: {
        metafields: [
          {
            ownerId: shopId, 
            namespace: "cod_king",
            key: "config",
            type: "json",
            value: configJson
          }
        ]
      }
    }
  );

  return { success: true };
};

import { useAppBridge } from "@shopify/app-bridge-react";

export default function Index() {
  const configData = useLoaderData<typeof loader>();
  const config = configData.config;
  const actionData = useActionData<typeof action>();
  const submit = useSubmit();
  const navigation = useNavigation();
  const shopify = useAppBridge();
  const isSaving = navigation.state === "submitting";

  const [prepaidDiscountType, setPrepaidDiscountType] = useState(config.prepaidDiscountType);
  const [prepaidDiscountValue, setPrepaidDiscountValue] = useState(String(config.prepaidDiscountValue));
  
  const [partialPaymentType, setPartialPaymentType] = useState(config.partialPaymentType);
  const [partialPaymentValue, setPartialPaymentValue] = useState(String(config.partialPaymentValue));
  
  const [codFee, setCodFee] = useState(String(config.codFee));

  useEffect(() => {
    if (actionData?.success) {
      shopify.toast.show("Configuration saved successfully!");
    }
  }, [actionData]);

  const handleSave = () => {
    submit(
      {
        prepaidDiscountType,
        prepaidDiscountValue,
        partialPaymentType,
        partialPaymentValue,
        codFee,
      },
      { method: "POST" }
    );
  };

  const discountTypeOptions = [
    { label: "Percentage (%)", value: "PERCENTAGE" },
    { label: "Flat Amount (₹)", value: "FLAT" },
  ];

  return (
    <Page title="App Configuration">
      <Layout>
        <Layout.Section>
          <BlockStack gap="500">
            {actionData?.success && (
              <Banner title="Settings saved successfully!" tone="success" />
            )}
            {configData.activationSuccess && (
              <Banner title="Payment Customization Activated!" tone="success">
                The 'Hide Payment Methods' checkout rule was successfully enabled in your store settings.
              </Banner>
            )}
            {configData.activationError && (
              <Banner title="Failed to activate checkout rule" tone="critical">
                {configData.activationError}
              </Banner>
            )}

            <Card>
              <BlockStack gap="400">
                <Text as="h2" variant="headingMd">Prepaid Discount Settings</Text>
                <Text as="p" tone="subdued">Offer a discount to customers who pay the full amount upfront.</Text>
                
                <InlineStack gap="400" align="start">
                  <Select
                    label="Discount Type"
                    options={discountTypeOptions}
                    value={prepaidDiscountType}
                    onChange={setPrepaidDiscountType}
                  />
                  <TextField
                    label="Discount Value"
                    type="number"
                    value={prepaidDiscountValue}
                    onChange={setPrepaidDiscountValue}
                    autoComplete="off"
                  />
                </InlineStack>
              </BlockStack>
            </Card>

            <Card>
              <BlockStack gap="400">
                <Text as="h2" variant="headingMd">Partial Payment (Deposit) Settings</Text>
                <Text as="p" tone="subdued">Require customers to pay a deposit amount online before confirming COD order.</Text>
                
                <InlineStack gap="400" align="start">
                  <Select
                    label="Deposit Type"
                    options={discountTypeOptions}
                    value={partialPaymentType}
                    onChange={setPartialPaymentType}
                  />
                  <TextField
                    label="Deposit Value"
                    type="number"
                    value={partialPaymentValue}
                    onChange={setPartialPaymentValue}
                    autoComplete="off"
                  />
                </InlineStack>
              </BlockStack>
            </Card>

            <Card>
              <BlockStack gap="400">
                <Text as="h2" variant="headingMd">Cash On Delivery (COD) Settings</Text>
                <Text as="p" tone="subdued">Add an extra fee for customers choosing standard COD.</Text>
                
                <TextField
                  label="COD Fee (Flat Amount)"
                  type="number"
                  value={codFee}
                  onChange={setCodFee}
                  autoComplete="off"
                />
              </BlockStack>
            </Card>

            <InlineStack align="end">
              <Button variant="primary" onClick={handleSave} loading={isSaving}>
                Save Settings
              </Button>
            </InlineStack>
          </BlockStack>
        </Layout.Section>
      </Layout>
    </Page>
  );
}
